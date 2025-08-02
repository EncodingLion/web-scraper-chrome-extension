/**
 * Popup Macro Manager
 * Handles the popup interface for managing macros
 */

class PopupMacroManager {
    constructor() {
        this.macros = [];
        this.initialize();
    }

    async initialize() {
        try {
            // Initialize storage
            await macroStorage.initialize();
            
            // Load macros and update UI
            await this.loadMacros();
            
            // Setup event listeners
            this.setupEventListeners();
            
            // Update macro count
            this.updateMacroCount();
        } catch (error) {
            console.error('Error initializing popup:', error);
            this.showError('Failed to initialize macro manager');
        }
    }

    async loadMacros() {
        try {
            this.macros = await macroStorage.getAllMacros();
        } catch (error) {
            console.error('Error loading macros:', error);
            this.macros = [];
        }
    }

    setupEventListeners() {
        // Manage Macros button
        const manageMacrosBtn = document.getElementById('manageMacros');
        if (manageMacrosBtn) {
            manageMacrosBtn.addEventListener('click', () => {
                this.openMacroManager();
            });
        }

        // Import/Export button
        const importExportBtn = document.getElementById('importExport');
        if (importExportBtn) {
            importExportBtn.addEventListener('click', () => {
                this.openImportExport();
            });
        }

        // Settings button
        const settingsBtn = document.getElementById('settings');
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => {
                this.openSettings();
            });
        }
    }

    updateMacroCount() {
        const countElement = document.getElementById('macroCount');
        if (countElement) {
            countElement.textContent = this.macros.length;
        }
    }

    openMacroManager() {
        // Create a new tab with the macro manager
        chrome.tabs.create({
            url: chrome.runtime.getURL('options_page/options.html#macros')
        });
        window.close();
    }

    openImportExport() {
        // Create a new tab with import/export functionality
        chrome.tabs.create({
            url: chrome.runtime.getURL('options_page/options.html#import-export')
        });
        window.close();
    }

    openSettings() {
        // Create a new tab with settings
        chrome.tabs.create({
            url: chrome.runtime.getURL('options_page/options.html#settings')
        });
        window.close();
    }

    showError(message) {
        // Simple error display - could be enhanced with better UI
        console.error(message);
        
        // Update the macro count to show error state
        const countElement = document.getElementById('macroCount');
        if (countElement) {
            countElement.textContent = '!';
            countElement.style.color = '#e74c3c';
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PopupMacroManager();
});
