import i18n from './i18n.js';

// SantaNote Dashboard - Application Logic
import { compileMarkdown, compileInlineMarkdown, escapeHtml } from './render.js';
import mermaid from 'mermaid';

// Initialize Mermaid with North Pole palette
mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  themeVariables: {
    primaryColor: '#15803d',
    primaryTextColor: '#fff',
    primaryBorderColor: '#22c55e',
    lineColor: '#f59e0b',
    secondaryColor: '#1e3a2f',
    tertiaryColor: '#0f241c',
  }
});

// Application state
const state = {
  documents: [],          // Flat list of documents for search & dropdowns
  documentTree: [],       // Hierarchical structure of documents
  tags: [],               // List of all tags
  activeDocId: null,      // Currently displayed document ID
  isEditMode: false,      // Whether editor pane is active
  isEditingNew: false,    // Whether we are creating a new document (vs editing existing)
  newDocParentId: null,   // Parent ID if creating a nested sub-document
  expandedNodes: new Set(), // Set of document IDs that are expanded in the tree
};

// Auto-save debounce timer
let autosaveTimeout = null;

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
  await i18n.init();
  initApp();
});

// Setup events, fetch initial data
async function initApp() {
  // Add mobile class helper to body if screen size is changed
  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
      document.body.classList.remove('sidebar-open');
    }
  });

  // Setup event listeners for action buttons
  setupEventListeners();

  // Setup language selector
  const langSelector = document.getElementById('lang-selector');
  if (langSelector) {
    langSelector.value = i18n.locale;
    langSelector.addEventListener('change', (e) => {
      i18n.setLanguage(e.target.value);
    });
  }

  // Dialog Accessibility & Light Dismiss Fallback
  setupSearchDialog();

  // Easter Egg: Clickable Santa Avatar hat toggle & Christmas countdown
  setupSantaAvatarEasterEgg();

  // Load initial tags and documents
  await Promise.all([
    fetchTags(),
    fetchDocuments()
  ]);

  // Handle URL hash routing if activeDocId was specified, e.g. #doc-uuid
  handleHashRouting();
  window.addEventListener('hashchange', handleHashRouting);
}

// Setup core event listeners
function setupEventListeners() {
  // Mobile drawer toggle buttons
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileCloseBtn = document.getElementById('mobile-close-btn');

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      document.body.classList.add('sidebar-open');
    });
  }

  if (mobileCloseBtn) {
    mobileCloseBtn.addEventListener('click', () => {
      document.body.classList.remove('sidebar-open');
    });
  }

  // Sidebar controls
  document.getElementById('new-doc-btn')?.addEventListener('click', () => {
    openEditorForNew(null);
  });
  
  document.getElementById('empty-new-doc-btn')?.addEventListener('click', () => {
    openEditorForNew(null);
  });

  document.getElementById('create-sub-doc-btn')?.addEventListener('click', () => {
    if (state.activeDocId) {
      openEditorForNew(state.activeDocId);
    }
  });

  document.getElementById('toggle-edit-btn')?.addEventListener('click', () => {
    if (state.activeDocId) {
      toggleEditMode();
    }
  });

  document.getElementById('delete-doc-btn')?.addEventListener('click', () => {
    if (state.activeDocId) {
      confirmDeleteDocument(state.activeDocId);
    }
  });

  // Editor form submit & cancel
  document.getElementById('doc-editor-form')?.addEventListener('submit', handleFormSubmit);
  
  document.getElementById('editor-cancel-btn')?.addEventListener('click', () => {
    exitEditMode(false);
  });

  // Inline Tag creation button
  document.getElementById('inline-create-tag-btn')?.addEventListener('click', createInlineTag);
  document.getElementById('inline-tag-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      createInlineTag();
    }
  });

  // Search trigger & close
  const searchTrigger = document.getElementById('search-trigger-btn');
  const searchDialog = document.getElementById('search-dialog');
  const searchClose = document.getElementById('search-close-btn');
  const searchInput = document.getElementById('search-input');

  if (searchTrigger && searchDialog) {
    searchTrigger.addEventListener('click', () => {
      searchDialog.showModal();
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
        performSearch('');
      }
    });
  }

  if (searchClose && searchDialog) {
    searchClose.addEventListener('click', () => {
      searchDialog.close();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      performSearch(e.target.value);
    });
  }

  // Real-time Auto-save typing listeners on title and textarea
  const editorTitle = document.getElementById('editor-title');
  const editorMarkdown = document.getElementById('editor-markdown');
  
  if (editorTitle) {
    editorTitle.addEventListener('input', () => {
      if (!state.isEditingNew) triggerAutosave();
    });
  }
  
  if (editorMarkdown) {
    editorMarkdown.addEventListener('input', () => {
      if (!state.isEditingNew) triggerAutosave();
    });
  }

  // File Import Button and Input handlers
  const importFileBtn = document.getElementById('import-file-btn');
  const fileImportInput = document.getElementById('file-import-input');

  async function handleFileImport(file) {
    try {
      const content = await file.text();
      const editorMarkdown = document.getElementById('editor-markdown');
      const editorTitle = document.getElementById('editor-title');

      if (editorMarkdown) {
        editorMarkdown.value = content;
        editorMarkdown.dispatchEvent(new Event('input', { bubbles: true }));
      }

      if (editorTitle && !editorTitle.value.trim()) {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        editorTitle.value = nameWithoutExt;
        editorTitle.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (err) {
      console.error('Error reading/importing file:', err);
    }
  }

  if (importFileBtn) {
    importFileBtn.addEventListener('click', async () => {
      if (window.showOpenFilePicker) {
        try {
          const [handle] = await window.showOpenFilePicker({
            types: [
              {
                description: 'Markdown and Text Files',
                accept: {
                  'text/markdown': ['.md', '.markdown'],
                  'text/plain': ['.txt']
                }
              }
            ],
            excludeAcceptAllOption: false,
            multiple: false
          });
          const file = await handle.getFile();
          await handleFileImport(file);
        } catch (err) {
          if (err.name !== 'AbortError') {
            console.error('File picker error:', err);
          }
        }
      } else if (fileImportInput) {
        fileImportInput.click();
      }
    });
  }

  if (fileImportInput) {
    fileImportInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files.length > 0) {
        await handleFileImport(e.target.files[0]);
        fileImportInput.value = '';
      }
    });
  }
}

// Dialog Accessibility - Backdrop clicks fallback
function setupSearchDialog() {
  const searchDialog = document.getElementById('search-dialog');
  if (!searchDialog) return;

  // Fallback for browsers without 'closedBy' prototype support
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    searchDialog.addEventListener('click', (event) => {
      if (event.target !== searchDialog) return;
      const rect = searchDialog.getBoundingClientRect();
      const isDialogContent = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (isDialogContent) return;
      searchDialog.close();
    });
  }

  // Setup auto-save status indicator styling
  const statusSpan = document.getElementById('autosave-status');
  if (statusSpan) {
    statusSpan.style.cssText = 'font-size: 13px; font-weight: normal; margin-left: 12px; color: var(--text-muted); transition: color var(--transition-fast);';
  }
}

// Parse document uuid from window location hash
function handleHashRouting() {
  const hash = window.location.hash;
  if (hash && hash.startsWith('#doc-')) {
    const docId = hash.replace('#doc-', '');
    // Only load if not already active
    if (state.activeDocId !== docId) {
      loadDocument(docId);
    }
  }
}

// --- API Calls ---

// Fetch tag catalog
async function fetchTags() {
  try {
    const res = await fetch('/api/tags');
    if (!res.ok) throw new Error('Failed to load tags');
    state.tags = await res.json();
    renderTagCheckboxList();
  } catch (err) {
    console.error('Error fetching tags:', err);
  }
}

// Fetch documents (both tree hierarchy and flat array)
async function fetchDocuments() {
  try {
    const [flatRes, treeRes] = await Promise.all([
      fetch('/api/documents'),
      fetch('/api/documents?tree=true')
    ]);

    if (!flatRes.ok || !treeRes.ok) throw new Error('Failed to fetch documents');

    state.documents = await flatRes.json();
    state.documentTree = await treeRes.json();

    // Redraw sidebar tree structure
    renderSidebarTree();
    
    // Refresh editor parent selector
    updateParentSelector();
  } catch (err) {
    console.error('Error fetching documents:', err);
  }
}

// Fetch single document detail and display it
async function loadDocument(id) {
  try {
    const res = await fetch(`/api/documents/${id}`);
    if (!res.ok) {
      if (res.status === 404) {
        alert(i18n.t('app.error.doc_not_found') || 'Document not found.');
        showHomeState();
      }
      throw new Error(`Failed to load document ${id}`);
    }

    const doc = await res.json();
    
    // Set active
    state.activeDocId = id;
    window.location.hash = `doc-${id}`;
    
    // Expand path in sidebar tree
    expandPathToNode(id);
    
    // Reset view states
    state.isEditMode = false;
    state.isEditingNew = false;
    
    // Close sidebar on mobile once clicked
    document.body.classList.remove('sidebar-open');
    
    // Update active tree UI highlight
    renderSidebarTree();

    // Render Document Details in Reader View
    document.getElementById('reader-title').textContent = doc.title;
    document.getElementById('reader-author').textContent = doc.mock_author || 'Santa Claus';
    
    // Formatting Last Updated timestamp
    const dateOpts = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    const dateStr = new Date(doc.updated_at || doc.created_at).toLocaleDateString(i18n.locale, dateOpts);
    document.getElementById('reader-updated').textContent = dateStr;

    // Redraw tags list
    const tagsContainer = document.getElementById('reader-tags');
    tagsContainer.innerHTML = '';
    if (doc.tags && doc.tags.length > 0) {
      doc.tags.forEach(tag => {
        const pill = document.createElement('span');
        pill.className = `tag-pill ${getVerdictTagClass(tag.name)}`;
        pill.textContent = tag.name;
        tagsContainer.appendChild(pill);
      });
    }

    // Compile and render content body
    const bodyContainer = document.getElementById('reader-content');
    bodyContainer.innerHTML = compileMarkdown(doc.content);

    // Render Mermaid diagrams if any
    try {
      await mermaid.run({
        nodes: bodyContainer.querySelectorAll('.mermaid')
      });
    } catch (err) {
      console.error('Mermaid rendering failed:', err);
    }

    // Switch visible panes
    document.getElementById('empty-state').style.display = 'none';
    document.getElementById('editor-view').style.display = 'none';
    document.getElementById('reader-view').style.display = 'flex';
    document.getElementById('action-controls').style.display = 'flex';
    
    // Update breadcrumbs indicator
    updateBreadcrumbs(id);

  } catch (err) {
    console.error('Error loading document details:', err);
  }
}

// Redirect view to empty/home state
function showHomeState() {
  state.activeDocId = null;
  window.location.hash = '';
  document.getElementById('reader-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'none';
  document.getElementById('action-controls').style.display = 'none';
  document.getElementById('empty-state').style.display = 'flex';
  updateBreadcrumbs(null);
  renderSidebarTree();
}

// Recursively ensure all parents of selected node are expanded
function expandPathToNode(docId) {
  const findAndExpand = (items, targetId) => {
    for (const item of items) {
      if (item.id === targetId) {
        return true;
      }
      if (item.children && item.children.length > 0) {
        const found = findAndExpand(item.children, targetId);
        if (found) {
          state.expandedNodes.add(item.id);
          return true;
        }
      }
    }
    return false;
  };
  findAndExpand(state.documentTree, docId);
}

// --- DOM Rendering Helpers ---

// Render tree elements recursively into container
function renderSidebarTree() {
  const container = document.getElementById('tree-root');
  if (!container) return;

  container.innerHTML = '';
  
  if (state.documentTree.length === 0) {
    container.innerHTML = `<div style="padding: 10px 8px; font-size:12.5px; color: var(--text-muted); font-style:italic;">${i18n.t('app.sidebar.no_docs')}</div>`;
    return;
  }

  const listContainer = document.createElement('div');
  listContainer.className = 'tree-container';

  state.documentTree.forEach(node => {
    listContainer.appendChild(createTreeNodeElement(node));
  });

  container.appendChild(listContainer);
}

// Build node list elements
function createTreeNodeElement(node) {
  const itemEl = document.createElement('div');
  itemEl.className = 'tree-item';
  itemEl.setAttribute('data-id', node.id);

  const nodeWrapper = document.createElement('div');
  nodeWrapper.className = 'tree-node-wrapper';
  if (state.activeDocId === node.id) {
    nodeWrapper.classList.add('active');
  }

  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = state.expandedNodes.has(node.id);

  // Expander Chevron
  const toggleBtn = document.createElement('span');
  toggleBtn.className = 'tree-toggle-icon';
  if (hasChildren) {
    toggleBtn.innerHTML = `
      <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
        <path d="M19 9l-7 7-7-7"/>
      </svg>
    `;
    if (!isExpanded) {
      toggleBtn.classList.add('collapsed');
    }

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // Avoid triggering document load
      if (state.expandedNodes.has(node.id)) {
        state.expandedNodes.delete(node.id);
      } else {
        state.expandedNodes.add(node.id);
      }
      renderSidebarTree();
    });
  } else {
    toggleBtn.style.opacity = '0';
    toggleBtn.style.pointerEvents = 'none';
    toggleBtn.innerHTML = '<span style="width: 12px; display: inline-block;"></span>';
  }

  // Node icon (folder vs file)
  const iconSpan = document.createElement('span');
  iconSpan.className = 'tree-node-icon';
  if (hasChildren) {
    iconSpan.innerHTML = `
      <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
      </svg>
    `;
  } else {
    iconSpan.innerHTML = `
      <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/>
      </svg>
    `;
  }

  // Label text
  const titleSpan = document.createElement('span');
  titleSpan.className = 'tree-node-title';
  titleSpan.textContent = node.title;

  nodeWrapper.appendChild(toggleBtn);
  nodeWrapper.appendChild(iconSpan);
  nodeWrapper.appendChild(titleSpan);

  // Click to open document
  nodeWrapper.addEventListener('click', () => {
    loadDocument(node.id);
  });

  itemEl.appendChild(nodeWrapper);

  // Render sub-items if folder is open
  if (hasChildren) {
    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'tree-children';
    if (!isExpanded) {
      childrenContainer.classList.add('collapsed-list');
    }

    node.children.forEach(child => {
      childrenContainer.appendChild(createTreeNodeElement(child));
    });

    itemEl.appendChild(childrenContainer);
  }

  return itemEl;
}

// Generate document path breadcrumbs in top panel
function updateBreadcrumbs(docId) {
  const container = document.getElementById('breadcrumbs');
  if (!container) return;

  if (!docId) {
    container.innerHTML = `<span>${i18n.t('app.breadcrumbs.root')}</span>`;
    return;
  }

  const crumbs = [];
  let current = state.documents.find(d => d.id === docId);

  while (current) {
    crumbs.unshift(current);
    if (current.parent_id) {
      current = state.documents.find(d => d.id === current.parent_id);
    } else {
      current = null;
    }
  }

  let html = '<span class="crumb-link-root" style="cursor:pointer;">SantaNote</span>';
  crumbs.forEach((crumb, index) => {
    html += ' <span class="crumb-sep">&gt;</span> ';
    if (index === crumbs.length - 1) {
      html += `<span class="crumb-active">${escapeHtml(crumb.title)}</span>`;
    } else {
      html += `<span class="crumb-link" data-id="${crumb.id}" style="cursor:pointer; text-decoration: underline;">${escapeHtml(crumb.title)}</span>`;
    }
  });

  container.innerHTML = html;

  // Add click handler to root breadcrumb
  container.querySelector('.crumb-link-root')?.addEventListener('click', showHomeState);

  // Add click handlers to breadcrumbs nodes
  container.querySelectorAll('.crumb-link').forEach(el => {
    el.addEventListener('click', () => {
      const targetId = el.getAttribute('data-id');
      loadDocument(targetId);
    });
  });
}

// Populate tag options checkboxes list
function renderTagCheckboxList() {
  const container = document.getElementById('editor-tag-checkboxes');
  if (!container) return;

  container.innerHTML = '';
  
  if (state.tags.length === 0) {
    container.innerHTML = `<span style="font-size:12px; color: var(--text-muted); font-style:italic;">${i18n.t('app.editor.no_tags')}</span>`;
    return;
  }

  state.tags.forEach(tag => {
    const label = document.createElement('label');
    label.className = 'tag-checkbox-label';
    label.setAttribute('data-tag-id', tag.id);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = tag.id;

    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        label.classList.add('checked');
      } else {
        label.classList.remove('checked');
      }
    });

    const textSpan = document.createElement('span');
    textSpan.textContent = tag.name;

    label.appendChild(checkbox);
    label.appendChild(textSpan);
    container.appendChild(label);
  });
}

// Render parent dropdown lists inside Editor View
function updateParentSelector() {
  const selector = document.getElementById('editor-parent');
  if (!selector) return;

  selector.innerHTML = `<option value="">${i18n.t('app.editor.parent_none')}</option>`;

  // Avoid creating cycle loops by excluding the active document itself
  const options = state.documents.filter(doc => {
    if (state.isEditingNew) return true;
    return doc.id !== state.activeDocId;
  });

  options.forEach(doc => {
    const option = document.createElement('option');
    option.value = doc.id;
    option.textContent = doc.title;
    selector.appendChild(option);
  });
}

// --- CRUD Actions ---

// Toggle to Edit mode
function toggleEditMode() {
  if (!state.activeDocId) return;

  const doc = state.documents.find(d => d.id === state.activeDocId);
  if (!doc) return;

  state.isEditMode = true;
  state.isEditingNew = false;

  // Clear auto-save text indicator
  const statusEl = document.getElementById('autosave-status');
  if (statusEl) statusEl.textContent = '';

  // Setup form fields
  document.getElementById('editor-view-title').textContent = i18n.t('app.editor.title_edit');
  document.getElementById('editor-title').value = doc.title;
  document.getElementById('editor-markdown').value = doc.content || '';
  
  // Refresh parent selector options and preselect parent
  updateParentSelector();
  document.getElementById('editor-parent').value = doc.parent_id || '';

  // Tick document's current tags
  const associatedTagIds = (doc.tags || []).map(t => t.id);
  document.querySelectorAll('#editor-tag-checkboxes input[type="checkbox"]').forEach(checkbox => {
    const tagId = parseInt(checkbox.value, 10);
    const isChecked = associatedTagIds.includes(tagId);
    checkbox.checked = isChecked;
    
    // Toggle design class on wrapper label
    const label = checkbox.parentElement;
    if (isChecked) {
      label.classList.add('checked');
    } else {
      label.classList.remove('checked');
    }
  });

  // Switch pane views
  document.getElementById('reader-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'flex';
}

// Open Editor in creation mode (parent can be null or a document ID)
function openEditorForNew(parentId = null) {
  state.isEditMode = true;
  state.isEditingNew = true;
  state.newDocParentId = parentId;

  // Clear autosave status text
  const statusEl = document.getElementById('autosave-status');
  if (statusEl) statusEl.textContent = '';

  // Clear fields
  document.getElementById('editor-view-title').textContent = i18n.t('app.editor.title_new');
  document.getElementById('editor-title').value = '';
  document.getElementById('editor-markdown').value = '';
  
  // Set default parent
  updateParentSelector();
  document.getElementById('editor-parent').value = parentId || '';

  // Untick all tags
  document.querySelectorAll('#editor-tag-checkboxes input[type="checkbox"]').forEach(checkbox => {
    checkbox.checked = false;
    checkbox.parentElement.classList.remove('checked');
  });

  // Close sidebar on mobile
  document.body.classList.remove('sidebar-open');

  // Switch views
  document.getElementById('empty-state').style.display = 'none';
  document.getElementById('reader-view').style.display = 'none';
  document.getElementById('editor-view').style.display = 'flex';
  
  // Auto focus title field
  setTimeout(() => {
    document.getElementById('editor-title').focus();
  }, 100);
}

// Exit Editor view back to Reader or Empty state
function exitEditMode(saved = false) {
  if (autosaveTimeout) clearTimeout(autosaveTimeout);
  
  state.isEditMode = false;

  if (saved && state.activeDocId) {
    loadDocument(state.activeDocId);
  } else if (state.activeDocId) {
    loadDocument(state.activeDocId);
  } else {
    showHomeState();
  }
}

// Debounced Auto-save action
function triggerAutosave() {
  if (state.isEditingNew) return; // Do not auto-save new unsaved documents

  const statusEl = document.getElementById('autosave-status');
  if (statusEl) {
    statusEl.textContent = i18n.t('app.editor.saving');
    statusEl.style.color = 'var(--accent)';
  }

  if (autosaveTimeout) clearTimeout(autosaveTimeout);

  autosaveTimeout = setTimeout(async () => {
    try {
      const title = document.getElementById('editor-title').value.trim();
      const content = document.getElementById('editor-markdown').value;
      const parent_id = document.getElementById('editor-parent').value || null;

      if (!title) {
        if (statusEl) {
          statusEl.textContent = i18n.t('app.editor.title_required');
          statusEl.style.color = 'var(--danger)';
        }
        return;
      }

      // Collect checked tags
      const tagIds = [];
      document.querySelectorAll('#editor-tag-checkboxes input[type="checkbox"]:checked').forEach(cb => {
        tagIds.push(parseInt(cb.value, 10));
      });

      const payload = { title, content, parent_id, tags: tagIds };

      const res = await fetch(`/api/documents/${state.activeDocId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Failed to auto-save');

      const updatedDoc = await res.json();

      // Sync active state data
      const idx = state.documents.findIndex(d => d.id === state.activeDocId);
      if (idx !== -1) {
        state.documents[idx] = updatedDoc;
      }

      // Refresh document tree list in sidebar
      const treeRes = await fetch('/api/documents?tree=true');
      if (treeRes.ok) {
        state.documentTree = await treeRes.json();
        renderSidebarTree();
      }

      updateBreadcrumbs(state.activeDocId);

      if (statusEl) {
        statusEl.textContent = i18n.t('app.editor.saved');
        statusEl.style.color = 'var(--success)';
        setTimeout(() => {
          if (statusEl.textContent === i18n.t('app.editor.saved')) {
            statusEl.textContent = '';
          }
        }, 2000);
      }

    } catch (err) {
      console.error('Autosave error:', err);
      if (statusEl) {
        statusEl.textContent = i18n.t('app.editor.save_error');
        statusEl.style.color = 'var(--danger)';
      }
    }
  }, 1200);
}

// Handle Form Submission (Save Button)
async function handleFormSubmit(e) {
  e.preventDefault();

  if (autosaveTimeout) clearTimeout(autosaveTimeout);

  const title = document.getElementById('editor-title').value.trim();
  const content = document.getElementById('editor-markdown').value;
  const parent_id = document.getElementById('editor-parent').value || null;

  if (!title) {
    alert(i18n.t('app.editor.title_required'));
    return;
  }

  // Get selected tags
  const tagIds = [];
  document.querySelectorAll('#editor-tag-checkboxes input[type="checkbox"]:checked').forEach(cb => {
    tagIds.push(parseInt(cb.value, 10));
  });

  const payload = { title, content, parent_id, tags: tagIds };

  try {
    let res;
    let savedDoc;

    if (state.isEditingNew) {
      // POST Request
      res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to create document');
      }

      savedDoc = await res.json();
      state.activeDocId = savedDoc.id;
    } else {
      // PUT Request
      res = await fetch(`/api/documents/${state.activeDocId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to update document');
      }

      savedDoc = await res.json();
    }

    // Refresh memory cache datasets
    await fetchDocuments();

    // Transition back to Reader pane
    exitEditMode(true);

  } catch (err) {
    console.error('Form saving failed:', err);
    alert(`${i18n.t('app.error.save_failed')}: ${err.message}`);
  }
}

// Trigger Document Deletion
async function confirmDeleteDocument(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;

  const confirmMsg = i18n.t('app.editor.delete_confirm').replace('{title}', doc.title);
  if (!confirm(confirmMsg)) return;

  try {
    const res = await fetch(`/api/documents/${id}`, {
      method: 'DELETE'
    });

    if (!res.ok) throw new Error('Deletion failed');

    // Remove from active selection
    state.activeDocId = null;

    // Refresh list cache
    await fetchDocuments();

    // Return to empty dashboard screen
    showHomeState();
  } catch (err) {
    console.error('Error deleting document:', err);
    alert(i18n.t('app.error.delete_failed'));
  }
}

// --- Inline Tag Creation ---

async function createInlineTag() {
  const input = document.getElementById('inline-tag-input');
  if (!input) return;

  const tagName = input.value.trim();
  if (!tagName) return;

  try {
    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: tagName })
    });

    if (!res.ok) throw new Error('Failed to create tag');

    const newTag = await res.json();

    // Refresh tags list
    await fetchTags();

    // Clear input
    input.value = '';

    // Auto check the newly created tag in the editor list
    setTimeout(() => {
      const checkbox = document.querySelector(`#editor-tag-checkboxes input[value="${newTag.id}"]`);
      if (checkbox) {
        checkbox.checked = true;
        checkbox.parentElement.classList.add('checked');
      }
    }, 100);

  } catch (err) {
    console.error('Error creating inline tag:', err);
    alert(i18n.t('app.error.tag_failed'));
  }
}

// --- Search System ---

function performSearch(query) {
  const resultsContainer = document.getElementById('search-results-list');
  const metaContainer = document.getElementById('search-results-meta');
  if (!resultsContainer || !metaContainer) return;

  resultsContainer.innerHTML = '';

  const cleanQuery = query.trim().toLowerCase();

  if (!cleanQuery) {
    metaContainer.textContent = i18n.t('app.search.hint');
    return;
  }

  // Easter Egg #1: Secret North Pole Search Trigger
  const isSecretTrigger = cleanQuery === 'hohoho' || cleanQuery === 'grinch';
  if (isSecretTrigger) {
    triggerNorthPoleSnowstorm();
    playSleighBellChime();
  }

  // Client side fuzzy filter
  const matches = state.documents.filter(doc => {
    const titleMatch = doc.title.toLowerCase().includes(cleanQuery);
    const contentMatch = (doc.content || '').toLowerCase().includes(cleanQuery);
    return titleMatch || contentMatch;
  });

  const totalCount = matches.length + (isSecretTrigger ? 1 : 0);
  metaContainer.textContent = i18n.t('app.search.results_count').replace('{count}', totalCount);

  if (isSecretTrigger) {
    const secretItem = document.createElement('div');
    secretItem.className = 'search-result-item secret-dossier-item';
    secretItem.innerHTML = `
      <div class="search-result-title">🎅 Confidential: Whoville Incident Report — The Grinch</div>
      <div class="search-result-snippet">Secret North Pole Dossier • Heart Size: +300% • Status upgraded to Nice List!</div>
    `;
    secretItem.addEventListener('click', () => {
      document.getElementById('search-dialog').close();
      openSecretGrinchDossier();
    });
    resultsContainer.appendChild(secretItem);
  }

  if (totalCount === 0) {
    resultsContainer.innerHTML = `<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size:14px;">${i18n.t('app.search.no_results')}</div>`;
    return;
  }

  matches.forEach(doc => {
    const item = document.createElement('div');
    item.className = 'search-result-item';

    const title = document.createElement('div');
    title.className = 'search-result-title';
    title.textContent = doc.title;

    const snippet = document.createElement('div');
    snippet.className = 'search-result-snippet';
    
    // Create snippet around search term in content
    const content = doc.content || '';
    const idx = content.toLowerCase().indexOf(cleanQuery);
    if (idx !== -1) {
      const start = Math.max(0, idx - 40);
      const end = Math.min(content.length, idx + query.length + 40);
      let slice = content.substring(start, end);
      if (start > 0) slice = '...' + slice;
      if (end < content.length) slice = slice + '...';
      snippet.textContent = slice;
    } else {
      snippet.textContent = content.substring(0, 80) + (content.length > 80 ? '...' : '');
    }

    item.appendChild(title);
    item.appendChild(snippet);

    item.addEventListener('click', () => {
      document.getElementById('search-dialog').close();
      loadDocument(doc.id);
    });

    resultsContainer.appendChild(item);
  });
}

// Rendering logic is now imported from render.js

// --- North Pole Helpers & Easter Eggs ---

function getVerdictTagClass(name) {
  const lower = (name || '').toLowerCase();
  if (lower.includes('nice')) return 'tag-nice';
  if (lower.includes('naughty') || lower.includes('coal')) return 'tag-naughty';
  if (lower.includes('probation') || lower.includes('cookies')) return 'tag-probation';
  return '';
}

function setupSantaAvatarEasterEgg() {
  const avatar = document.querySelector('.profile-avatar');
  if (!avatar) return;
  avatar.style.cursor = 'pointer';
  avatar.title = 'Click for North Pole Sleigh Countdown';
  avatar.addEventListener('click', () => {
    avatar.classList.toggle('santa-hat-active');
    const now = new Date();
    const xmas = new Date(now.getFullYear(), 11, 25);
    if (now > xmas) xmas.setFullYear(now.getFullYear() + 1);
    const daysLeft = Math.ceil((xmas - now) / (1000 * 60 * 60 * 24));
    showNorthPoleToast(`🎅 Ho Ho Ho! ${daysLeft} day(s) until Christmas launch!`);
  });
}

function showNorthPoleToast(message) {
  let toast = document.getElementById('northpole-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'northpole-toast';
    toast.className = 'northpole-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('visible');
  }, 3500);
}

function triggerNorthPoleSnowstorm() {
  if (document.getElementById('snowstorm-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'snowstorm-overlay';
  overlay.className = 'snowstorm-overlay';
  for (let i = 0; i < 36; i++) {
    const flake = document.createElement('span');
    flake.className = 'snowflake-particle';
    flake.textContent = i % 3 === 0 ? '❄️' : '❅';
    flake.style.left = `${Math.random() * 100}%`;
    flake.style.animationDuration = `${2.5 + Math.random() * 2.5}s`;
    flake.style.animationDelay = `${Math.random() * 1.2}s`;
    flake.style.fontSize = `${12 + Math.random() * 14}px`;
    overlay.appendChild(flake);
  }
  document.body.appendChild(overlay);
  setTimeout(() => overlay.remove(), 5000);
}

function playSleighBellChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 783.99, 1046.5]; // E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.36);
    });
  } catch {
    // Ignore audio errors in restricted/headless browsers
  }
}

function openSecretGrinchDossier() {
  state.activeDocId = null;
  document.getElementById('reader-title').textContent = 'Confidential: Whoville Incident Report — The Grinch';
  document.getElementById('reader-author').textContent = 'Santa Claus, Chief Toy Officer';
  document.getElementById('reader-updated').textContent = 'Dec 24 (Checked Twice)';
  const tagsContainer = document.getElementById('reader-tags');
  tagsContainer.innerHTML = '<span class="tag-pill tag-nice">Nice</span><span class="tag-pill tag-probation">Heart +300%</span>';
  document.getElementById('reader-content').innerHTML = compileMarkdown(
    '# Whoville Sector Audit\n\n- **Previous Verdict:** Coal-Eligible\n- **Updated Verdict:** **Nice**\n- **Field Note:** Returned all stolen Roast Beast and shared toys with sibling & Whoville residents.\n\n> *"Maybe Christmas doesn\'t come from a store. Maybe Christmas, perhaps, means a little bit more."*'
  );
  document.getElementById('empty-state').style.display = 'none';
  document.getElementById('editor-view').style.display = 'none';
  document.getElementById('action-controls').style.display = 'none';
  document.getElementById('reader-view').style.display = 'flex';
}
