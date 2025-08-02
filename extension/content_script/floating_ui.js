/**
 * Floating UI Component for JSMacro Runner
 * Handles the floating popup interface for macro selection and creation
 */

class FloatingUI {
    constructor() {
        this.container = null;
        this.isVisible = false;
        this.selectedIndex = -1;
        this.filteredMacros = [];
        this.currentQuery = '';
        this.coordinates = { x: 0, y: 0 };
        
        // Bind methods
        this.handleTriggerActivated = this.handleTriggerActivated.bind(this);
        this.handleTriggerQueryUpdated = this.handleTriggerQueryUpdated.bind(this);
        this.handleTriggerCancelled = this.handleTriggerCancelled.bind(this);
        this.handleKeyDown = this.handleKeyDown.bind(this);
        this.handleDocumentClick = this.handleDocumentClick.bind(this);
        
        this.initialize();
    }

    initialize() {
        // Listen for trigger events
        document.addEventListener('macroTriggerActivated', this.handleTriggerActivated);
        document.addEventListener('macroTriggerQueryUpdated', this.handleTriggerQueryUpdated);
        document.addEventListener('macroTriggerCancelled', this.handleTriggerCancelled);
        document.addEventListener('macroTriggerKeyDown', this.handleKeyDown);
        document.addEventListener('click', this.handleDocumentClick, true);
        
        // Inject CSS
        this.injectCSS();
    }

    injectCSS() {
        if (document.getElementById('jsmacro-floating-ui-styles')) return;
        
        const link = document.createElement('link');
        link.id = 'jsmacro-floating-ui-styles';
        link.rel = 'stylesheet';
        link.href = chrome.runtime.getURL('content_script/floating_ui.css');
        document.head.appendChild(link);
    }

    async handleTriggerActivated(event) {
        const { element, position, query, coordinates } = event.detail;
        this.coordinates = coordinates;
        this.currentQuery = query;
        
        await this.show(query);
    }

    async handleTriggerQueryUpdated(event) {
        const { query } = event.detail;
        this.currentQuery = query;
        await this.updateMacros(query);
    }

    handleTriggerCancelled(event) {
        this.hide();
    }

    handleKeyDown(event) {
        if (!this.isVisible) return;
        
        const { key, originalEvent } = event.detail;
        
        switch (key) {
            case 'ArrowUp':
                this.selectPrevious();
                originalEvent.preventDefault();
                break;
            case 'ArrowDown':
                this.selectNext();
                originalEvent.preventDefault();
                break;
            case 'Enter':
                this.executeSelected();
                originalEvent.preventDefault();
                break;
            case 'Tab':
                this.executeSelected();
                originalEvent.preventDefault();
                break;
            case 'Escape':
                this.hide();
                originalEvent.preventDefault();
                break;
        }
    }

    handleDocumentClick(event) {
        if (!this.isVisible) return;
        
        // Don't hide if clicking within the UI
        if (this.container && this.container.contains(event.target)) {
            return;
        }
        
        // Don't hide if clicking on macro trigger elements
        if (macroTrigger && macroTrigger.isUIElement(event.target)) {
            return;
        }
        
        this.hide();
    }

    async show(query = '') {
        if (this.isVisible) {
            await this.updateMacros(query);
            return;
        }
        
        this.createContainer();
        await this.updateMacros(query);
        this.position();
        this.isVisible = true;
        
        // Animate in
        requestAnimationFrame(() => {
            this.container.classList.add('visible');
        });
    }

    hide() {
        if (!this.isVisible || !this.container) return;
        
        this.isVisible = false;
        this.container.classList.remove('visible');
        
        // Remove after animation
        setTimeout(() => {
            if (this.container && this.container.parentNode) {
                this.container.parentNode.removeChild(this.container);
            }
            this.container = null;
            this.selectedIndex = -1;
            this.filteredMacros = [];
        }, 150);
    }

    createContainer() {
        if (this.container) return;
        
        this.container = document.createElement('div');
        this.container.className = 'jsmacro-floating-ui jsmacro-ui-element';
        this.container.innerHTML = this.getHTML();
        
        document.body.appendChild(this.container);
        
        // Add event listeners
        this.setupEventListeners();
    }

    getHTML() {
        return `
            <div class="jsmacro-ui-header">
                <h3 class="jsmacro-ui-title">
                    ⚡ JSMacro Runner
                </h3>
                <p class="jsmacro-ui-subtitle">Select a macro or create a new one</p>
            </div>
            
            <div class="jsmacro-search-container">
                <input 
                    type="text" 
                    class="jsmacro-search-input" 
                    placeholder="Search macros..."
                    value="${this.currentQuery}"
                >
            </div>
            
            <div class="jsmacro-macro-list">
                <div class="jsmacro-loading">
                    <div class="jsmacro-loading-spinner"></div>
                    Loading macros...
                </div>
            </div>
            
            <div class="jsmacro-create-new">
                <button class="jsmacro-create-button">
                    ➕ Create New Macro
                </button>
            </div>
            
            <div class="jsmacro-keyboard-hints">
                <div class="jsmacro-keyboard-hint">
                    <span class="jsmacro-key">↑↓</span> Navigate
                </div>
                <div class="jsmacro-keyboard-hint">
                    <span class="jsmacro-key">Enter</span> Select
                </div>
                <div class="jsmacro-keyboard-hint">
                    <span class="jsmacro-key">Esc</span> Cancel
                </div>
            </div>
        `;
    }

    setupEventListeners() {
        if (!this.container) return;
        
        // Search input
        const searchInput = this.container.querySelector('.jsmacro-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.currentQuery = e.target.value;
                this.updateMacros(this.currentQuery);
            });
            
            // Focus the search input
            setTimeout(() => searchInput.focus(), 50);
        }
        
        // Create new macro button
        const createButton = this.container.querySelector('.jsmacro-create-button');
        if (createButton) {
            createButton.addEventListener('click', () => {
                this.createNewMacro();
            });
        }
        
        // Macro list clicks
        const macroList = this.container.querySelector('.jsmacro-macro-list');
        if (macroList) {
            macroList.addEventListener('click', (e) => {
                const macroItem = e.target.closest('.jsmacro-macro-item');
                if (macroItem) {
                    const index = parseInt(macroItem.dataset.index);
                    this.selectMacro(index);
                    this.executeSelected();
                }
            });
            
            // Hover effects
            macroList.addEventListener('mouseover', (e) => {
                const macroItem = e.target.closest('.jsmacro-macro-item');
                if (macroItem) {
                    const index = parseInt(macroItem.dataset.index);
                    this.selectMacro(index);
                }
            });
        }
    }

    async updateMacros(query = '') {
        if (!this.container) return;
        
        const macroList = this.container.querySelector('.jsmacro-macro-list');
        if (!macroList) return;
        
        try {
            // Get macros from storage
            const allMacros = await macroStorage.getAllMacros();
            
            // Filter macros based on query
            this.filteredMacros = this.filterMacros(allMacros, query);
            
            // Update UI
            if (this.filteredMacros.length === 0) {
                macroList.innerHTML = this.getEmptyStateHTML(query);
            } else {
                macroList.innerHTML = this.getMacroListHTML();
                this.selectedIndex = 0; // Select first item by default
                this.updateSelection();
            }
        } catch (error) {
            console.error('Error loading macros:', error);
            macroList.innerHTML = this.getErrorStateHTML();
        }
    }

    filterMacros(macros, query) {
        if (!query.trim()) {
            // Return recent macros first, then all others
            const recent = macros
                .filter(m => m.lastUsed)
                .sort((a, b) => new Date(b.lastUsed) - new Date(a.lastUsed))
                .slice(0, 5);
            
            const others = macros
                .filter(m => !m.lastUsed)
                .sort((a, b) => a.name.localeCompare(b.name));
            
            return [...recent, ...others];
        }
        
        const lowerQuery = query.toLowerCase();
        return macros
            .filter(macro => {
                return macro.name.toLowerCase().includes(lowerQuery) ||
                       (macro.type === 'text' && macro.content.toLowerCase().includes(lowerQuery)) ||
                       (macro.type === 'js' && macro.code.toLowerCase().includes(lowerQuery));
            })
            .sort((a, b) => {
                // Prioritize name matches
                const aNameMatch = a.name.toLowerCase().startsWith(lowerQuery);
                const bNameMatch = b.name.toLowerCase().startsWith(lowerQuery);
                
                if (aNameMatch && !bNameMatch) return -1;
                if (!aNameMatch && bNameMatch) return 1;
                
                // Then by usage count
                return b.usageCount - a.usageCount;
            });
    }

    getMacroListHTML() {
        return this.filteredMacros.map((macro, index) => {
            const icon = macro.type === 'text' ? 'T' : 'JS';
            const description = this.getMacroDescription(macro);
            const usageText = macro.usageCount > 0 ? `${macro.usageCount} uses` : 'Never used';
            
            return `
                <button class="jsmacro-macro-item" data-index="${index}">
                    <div class="jsmacro-macro-icon ${macro.type}">
                        ${icon}
                    </div>
                    <div class="jsmacro-macro-content">
                        <div class="jsmacro-macro-name">${this.escapeHTML(macro.name)}</div>
                        <div class="jsmacro-macro-description">${this.escapeHTML(description)}</div>
                        <div class="jsmacro-macro-meta">
                            <span class="jsmacro-macro-type ${macro.type}">${macro.type}</span>
                            <span class="jsmacro-macro-usage">${usageText}</span>
                        </div>
                    </div>
                </button>
            `;
        }).join('');
    }

    getMacroDescription(macro) {
        if (macro.type === 'text') {
            return macro.content.length > 50 
                ? macro.content.substring(0, 50) + '...'
                : macro.content;
        } else if (macro.type === 'js') {
            const variableCount = macro.variables ? macro.variables.length : 0;
            const variableText = variableCount === 1 ? '1 variable' : `${variableCount} variables`;
            return `JavaScript macro with ${variableText}`;
        }
        return '';
    }

    getEmptyStateHTML(query) {
        if (query.trim()) {
            return `
                <div class="jsmacro-empty-state">
                    <div class="jsmacro-empty-icon">🔍</div>
                    <div class="jsmacro-empty-title">No macros found</div>
                    <div class="jsmacro-empty-description">
                        No macros match "${this.escapeHTML(query)}".<br>
                        Try a different search term or create a new macro.
                    </div>
                </div>
            `;
        } else {
            return `
                <div class="jsmacro-empty-state">
                    <div class="jsmacro-empty-icon">📝</div>
                    <div class="jsmacro-empty-title">No macros yet</div>
                    <div class="jsmacro-empty-description">
                        Create your first macro to get started!<br>
                        Macros can insert text or run JavaScript code.
                    </div>
                </div>
            `;
        }
    }

    getErrorStateHTML() {
        return `
            <div class="jsmacro-empty-state">
                <div class="jsmacro-empty-icon">⚠️</div>
                <div class="jsmacro-empty-title">Error loading macros</div>
                <div class="jsmacro-empty-description">
                    There was a problem loading your macros.<br>
                    Please try again.
                </div>
            </div>
        `;
    }

    selectMacro(index) {
        if (index < 0 || index >= this.filteredMacros.length) return;
        this.selectedIndex = index;
        this.updateSelection();
    }

    selectNext() {
        if (this.filteredMacros.length === 0) return;
        this.selectedIndex = (this.selectedIndex + 1) % this.filteredMacros.length;
        this.updateSelection();
    }

    selectPrevious() {
        if (this.filteredMacros.length === 0) return;
        this.selectedIndex = this.selectedIndex <= 0 
            ? this.filteredMacros.length - 1 
            : this.selectedIndex - 1;
        this.updateSelection();
    }

    updateSelection() {
        if (!this.container) return;
        
        const items = this.container.querySelectorAll('.jsmacro-macro-item');
        items.forEach((item, index) => {
            item.classList.toggle('selected', index === this.selectedIndex);
        });
        
        // Scroll selected item into view
        if (items[this.selectedIndex]) {
            items[this.selectedIndex].scrollIntoView({
                block: 'nearest',
                behavior: 'smooth'
            });
        }
    }

    async executeSelected() {
        if (this.selectedIndex < 0 || this.selectedIndex >= this.filteredMacros.length) {
            return;
        }
        
        const macro = this.filteredMacros[this.selectedIndex];
        this.hide();
        
        // Execute the macro through the trigger system
        if (macroTrigger) {
            macroTrigger.executeMacro(macro);
        }
    }

    createNewMacro() {
        this.hide();
        
        // Dispatch event to open macro creator
        const event = new CustomEvent('macroCreateNew', {
            detail: { query: this.currentQuery }
        });
        document.dispatchEvent(event);
    }

    position() {
        if (!this.container) return;
        
        const { x, y } = this.coordinates;
        const rect = this.container.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        
        let left = x;
        let top = y + 8; // Small offset below cursor
        
        // Adjust horizontal position if too close to right edge
        if (left + rect.width > viewportWidth - 16) {
            left = viewportWidth - rect.width - 16;
        }
        
        // Adjust horizontal position if too close to left edge
        if (left < 16) {
            left = 16;
        }
        
        // Adjust vertical position if too close to bottom edge
        if (top + rect.height > viewportHeight - 16) {
            top = y - rect.height - 8; // Position above cursor
        }
        
        // Adjust vertical position if too close to top edge
        if (top < 16) {
            top = 16;
        }
        
        this.container.style.left = left + 'px';
        this.container.style.top = top + 'px';
    }

    escapeHTML(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    destroy() {
        // Remove event listeners
        document.removeEventListener('macroTriggerActivated', this.handleTriggerActivated);
        document.removeEventListener('macroTriggerQueryUpdated', this.handleTriggerQueryUpdated);
        document.removeEventListener('macroTriggerCancelled', this.handleTriggerCancelled);
        document.removeEventListener('macroTriggerKeyDown', this.handleKeyDown);
        document.removeEventListener('click', this.handleDocumentClick, true);
        
        // Remove container
        this.hide();
        
        // Remove CSS
        const styles = document.getElementById('jsmacro-floating-ui-styles');
        if (styles) {
            styles.remove();
        }
    }
}

// Create singleton instance
const floatingUI = new FloatingUI();

// Export for use in other scripts
if (typeof window !== 'undefined') {
    window.FloatingUI = FloatingUI;
    window.floatingUI = floatingUI;
}
