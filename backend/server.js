import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import db, { initializeDatabase } from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Mock Auth Middleware
app.use((req, res, next) => {
  req.user = {
    name: 'Santa Claus, Chief Toy Officer'
  };
  next();
});

// GET /api/documents (returns tree/hierarchy or list of documents)
app.get('/api/documents', async (req, res) => {
  try {
    const docs = await db('documents').select('*');
    
    // Fetch tag associations
    const docTags = await db('document_tags')
      .join('tags', 'document_tags.tag_id', 'tags.id')
      .select('document_tags.document_id', 'tags.id as tag_id', 'tags.name as tag_name');
      
    // Group tags by document ID
    const tagsByDoc = {};
    docTags.forEach(dt => {
      if (!tagsByDoc[dt.document_id]) {
        tagsByDoc[dt.document_id] = [];
      }
      tagsByDoc[dt.document_id].push({ id: dt.tag_id, name: dt.tag_name });
    });
    
    // Attach tags to documents
    docs.forEach(doc => {
      doc.tags = tagsByDoc[doc.id] || [];
    });
    
    // Check if client requested a tree structure
    if (req.query.tree === 'true') {
      const buildTree = (items, parentId = null) => {
        return items
          .filter(item => item.parent_id === parentId)
          .map(item => ({
            ...item,
            children: buildTree(items, item.id)
          }));
      };
      return res.json(buildTree(docs));
    }
    
    res.json(docs);
  } catch (error) {
    console.error('Error fetching documents:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// GET /api/documents/:id (single document detail)
app.get('/api/documents/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const doc = await db('documents').where({ id }).first();
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    const tags = await db('document_tags')
      .join('tags', 'document_tags.tag_id', 'tags.id')
      .where('document_tags.document_id', id)
      .select('tags.id', 'tags.name');
      
    doc.tags = tags;
    res.json(doc);
  } catch (error) {
    console.error(`Error fetching document ${id}:`, error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/documents (create document)
app.post('/api/documents', async (req, res) => {
  const { title, content, parent_id, tags } = req.body;
  if (!title) {
    return res.status(400).json({ error: 'Title is required' });
  }
  
  const id = crypto.randomUUID();
  const mock_author = req.user.name;
  
  try {
    // Validate parent_id if provided
    if (parent_id) {
      const parentExists = await db('documents').where({ id: parent_id }).first();
      if (!parentExists) {
        return res.status(400).json({ error: 'Parent document does not exist' });
      }
    }
    
    await db.transaction(async (trx) => {
      await trx('documents').insert({
        id,
        title,
        content: content || '',
        parent_id: parent_id || null,
        mock_author,
        created_at: new Date(),
        updated_at: new Date()
      });
      
      if (Array.isArray(tags) && tags.length > 0) {
        const relations = tags.map(tagId => ({
          document_id: id,
          tag_id: tagId
        }));
        await trx('document_tags').insert(relations);
      }
    });
    
    // Fetch and return the newly created document
    const newDoc = await db('documents').where({ id }).first();
    const docTags = await db('document_tags')
      .join('tags', 'document_tags.tag_id', 'tags.id')
      .where('document_tags.document_id', id)
      .select('tags.id', 'tags.name');
      
    newDoc.tags = docTags;
    res.status(201).json(newDoc);
  } catch (error) {
    console.error('Error creating document:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// PUT /api/documents/:id (update document)
app.put('/api/documents/:id', async (req, res) => {
  const { id } = req.params;
  const { title, content, parent_id, tags } = req.body;
  
  try {
    const doc = await db('documents').where({ id }).first();
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    // Prevent self-referencing hierarchy or potential loops
    if (parent_id === id) {
      return res.status(400).json({ error: 'A document cannot be its own parent' });
    }
    
    if (parent_id) {
      const parentExists = await db('documents').where({ id: parent_id }).first();
      if (!parentExists) {
        return res.status(400).json({ error: 'Parent document does not exist' });
      }
    }
    
    await db.transaction(async (trx) => {
      await trx('documents')
        .where({ id })
        .update({
          title: title !== undefined ? title : doc.title,
          content: content !== undefined ? content : doc.content,
          parent_id: parent_id !== undefined ? parent_id : doc.parent_id,
          updated_at: new Date()
        });
        
      if (tags !== undefined && Array.isArray(tags)) {
        // Clear existing tags
        await trx('document_tags').where({ document_id: id }).del();
        
        if (tags.length > 0) {
          const relations = tags.map(tagId => ({
            document_id: id,
            tag_id: tagId
          }));
          await trx('document_tags').insert(relations);
        }
      }
    });
    
    // Fetch and return the updated document
    const updatedDoc = await db('documents').where({ id }).first();
    const docTags = await db('document_tags')
      .join('tags', 'document_tags.tag_id', 'tags.id')
      .where('document_tags.document_id', id)
      .select('tags.id', 'tags.name');
      
    updatedDoc.tags = docTags;
    res.json(updatedDoc);
  } catch (error) {
    console.error(`Error updating document ${id}:`, error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// DELETE /api/documents/:id (delete document)
app.delete('/api/documents/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const doc = await db('documents').where({ id }).first();
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    await db('documents').where({ id }).del();
    res.json({ message: 'Document deleted successfully', id });
  } catch (error) {
    console.error(`Error deleting document ${id}:`, error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// GET /api/tags
app.get('/api/tags', async (req, res) => {
  try {
    const tags = await db('tags').select('*');
    res.json(tags);
  } catch (error) {
    console.error('Error fetching tags:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// POST /api/tags
app.post('/api/tags', async (req, res) => {
  const { name } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Tag name is required' });
  }
  
  try {
    // Check if tag already exists to prevent duplicate error
    const existing = await db('tags').where({ name }).first();
    if (existing) {
      return res.status(200).json(existing);
    }
    
    const [inserted] = await db('tags').insert({ name }).returning('*');
    const tag = typeof inserted === 'object' ? inserted : { id: inserted, name };
    res.status(201).json(tag);
  } catch (error) {
    console.error('Error creating tag:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL) {
  const distPath = path.join(__dirname, '../dist');
  app.use(express.static(distPath));

  app.get('/app', (req, res) => {
    res.sendFile(path.join(distPath, 'app.html'));
  });

  app.get('/app.html', (req, res) => {
    res.sendFile(path.join(distPath, 'app.html'));
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Initialize database and start the server
initializeDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}).catch(err => {
  console.error('Failed to start server due to database initialization failure:', err);
  process.exit(1);
});
