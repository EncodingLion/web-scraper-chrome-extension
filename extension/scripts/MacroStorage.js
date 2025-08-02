/**
 * Macro Storage System
 * Handles saving, loading, and managing macros using Chrome storage API
 */

class MacroStorage {
    constructor() {
        this.storageKey = 'jsmacro_macros';
        this.settingsKey = 'jsmacro_settings';
        this.cache = new Map();
        this.initialized = false;
    }

    async initialize() {
        if (this.initialized) return;
        
        try {
            await this.loadMacros();
            this.initialized = true;
        } catch (error) {
            console.error('Failed to initialize MacroStorage:', error);
            throw error;
        }
    }

    async loadMacros() {
        return new Promise((resolve, reject) => {
            chrome.storage.local.get([this.storageKey], (result) => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                    return;
                }

                try {
                    const macrosData = result[this.storageKey] || {};
                    this.cache.clear();
                    
                    for (const [id, data] of Object.entries(macrosData)) {
                        const macro = createMacroFromJSON(data);
                        this.cache.set(id, macro);
                    }
                    
                    resolve(this.cache);
                } catch (error) {
                    reject(error);
                }
            });
        });
    }

    async saveMacros() {
        return new Promise((resolve, reject) => {
            const macrosData = {};
            for (const [id, macro] of this.cache.entries()) {
                macrosData[id] = macro.toJSON();
            }

            chrome.storage.local.set({ [this.storageKey]: macrosData }, () => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve();
                }
            });
        });
    }

    async saveMacro(macro) {
        if (!this.initialized) await this.initialize();
        
        this.cache.set(macro.id, macro);
        await this.saveMacros();
        return macro;
    }

    async getMacro(id) {
        if (!this.initialized) await this.initialize();
        return this.cache.get(id);
    }

    async getAllMacros() {
        if (!this.initialized) await this.initialize();
        return Array.from(this.cache.values());
    }

    async getMacrosByType(type) {
        const allMacros = await this.getAllMacros();
        return allMacros.filter(macro => macro.type === type);
    }

    async searchMacros(query) {
        const allMacros = await this.getAllMacros();
        const lowerQuery = query.toLowerCase();
        
        return allMacros.filter(macro => 
            macro.name.toLowerCase().includes(lowerQuery) ||
            (macro.type === 'text' && macro.content.toLowerCase().includes(lowerQuery)) ||
            (macro.type === 'js' && macro.code.toLowerCase().includes(lowerQuery))
        );
    }

    async deleteMacro(id) {
        if (!this.initialized) await this.initialize();
        
        const deleted = this.cache.delete(id);
        if (deleted) {
            await this.saveMacros();
        }
        return deleted;
    }

    async updateMacro(id, updates) {
        if (!this.initialized) await this.initialize();
        
        const macro = this.cache.get(id);
        if (!macro) {
            throw new Error('Macro not found: ' + id);
        }

        // Update properties
        Object.assign(macro, updates);
        macro.updatedAt = new Date().toISOString();
        
        await this.saveMacros();
        return macro;
    }

    async duplicateMacro(id) {
        if (!this.initialized) await this.initialize();
        
        const original = this.cache.get(id);
        if (!original) {
            throw new Error('Macro not found: ' + id);
        }

        const data = original.toJSON();
        data.name = data.name + ' (Copy)';
        delete data.id; // Let createMacroFromJSON generate a new ID
        
        const duplicate = createMacroFromJSON(data);
        await this.saveMacro(duplicate);
        return duplicate;
    }

    async getMacroStats() {
        const allMacros = await this.getAllMacros();
        
        const stats = {
            total: allMacros.length,
            textMacros: 0,
            jsMacros: 0,
            totalUsage: 0,
            mostUsed: null,
            recentlyUsed: []
        };

        let mostUsedCount = 0;
        const recentlyUsed = [];

        for (const macro of allMacros) {
            if (macro.type === 'text') stats.textMacros++;
            if (macro.type === 'js') stats.jsMacros++;
            
            stats.totalUsage += macro.usageCount;
            
            if (macro.usageCount > mostUsedCount) {
                mostUsedCount = macro.usageCount;
                stats.mostUsed = macro;
            }
            
            if (macro.lastUsed) {
                recentlyUsed.push({
                    macro,
                    lastUsed: new Date(macro.lastUsed)
                });
            }
        }

        // Sort by most recently used
        recentlyUsed.sort((a, b) => b.lastUsed - a.lastUsed);
        stats.recentlyUsed = recentlyUsed.slice(0, 5).map(item => item.macro);

        return stats;
    }

    async exportMacros(macroIds = null) {
        const allMacros = await this.getAllMacros();
        const macrosToExport = macroIds 
            ? allMacros.filter(macro => macroIds.includes(macro.id))
            : allMacros;

        const exportData = {
            version: '1.0.0',
            exportedAt: new Date().toISOString(),
            macros: macrosToExport.map(macro => macro.toJSON())
        };

        return JSON.stringify(exportData, null, 2);
    }

    async importMacros(jsonData, options = {}) {
        const { overwrite = false, prefix = '' } = options;
        
        try {
            const importData = JSON.parse(jsonData);
            
            if (!importData.macros || !Array.isArray(importData.macros)) {
                throw new Error('Invalid import data format');
            }

            const results = {
                imported: 0,
                skipped: 0,
                errors: []
            };

            for (const macroData of importData.macros) {
                try {
                    // Check if macro with same name exists
                    const existingMacros = await this.getAllMacros();
                    const existingMacro = existingMacros.find(m => m.name === macroData.name);
                    
                    if (existingMacro && !overwrite) {
                        results.skipped++;
                        continue;
                    }

                    // Create new macro
                    const macro = createMacroFromJSON(macroData);
                    if (prefix) {
                        macro.name = prefix + macro.name;
                    }
                    
                    // Generate new ID to avoid conflicts
                    macro.id = macro.generateId();
                    
                    await this.saveMacro(macro);
                    results.imported++;
                } catch (error) {
                    results.errors.push({
                        macro: macroData.name || 'Unknown',
                        error: error.message
                    });
                }
            }

            return results;
        } catch (error) {
            throw new Error('Failed to parse import data: ' + error.message);
        }
    }

    async getSettings() {
        return new Promise((resolve, reject) => {
            chrome.storage.local.get([this.settingsKey], (result) => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                    return;
                }

                const defaultSettings = {
                    triggerEnabled: true,
                    triggerSequence: '//',
                    showNotifications: true,
                    autoComplete: true,
                    maxRecentMacros: 10,
                    theme: 'light'
                };

                resolve({ ...defaultSettings, ...result[this.settingsKey] });
            });
        });
    }

    async saveSettings(settings) {
        return new Promise((resolve, reject) => {
            chrome.storage.local.set({ [this.settingsKey]: settings }, () => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve(settings);
                }
            });
        });
    }

    async clearAllMacros() {
        this.cache.clear();
        await this.saveMacros();
    }

    // Event listeners for storage changes
    onMacroChanged(callback) {
        chrome.storage.onChanged.addListener((changes, namespace) => {
            if (namespace === 'local' && changes[this.storageKey]) {
                callback(changes[this.storageKey]);
            }
        });
    }

    // Utility method to validate macro data
    validateMacro(macro) {
        if (!macro.name || typeof macro.name !== 'string') {
            throw new Error('Macro name is required and must be a string');
        }

        if (!macro.type || !['text', 'js'].includes(macro.type)) {
            throw new Error('Macro type must be either "text" or "js"');
        }

        if (macro.type === 'text' && (!macro.content || typeof macro.content !== 'string')) {
            throw new Error('TextMacro content is required and must be a string');
        }

        if (macro.type === 'js' && (!macro.code || typeof macro.code !== 'string')) {
            throw new Error('JSMacro code is required and must be a string');
        }

        return true;
    }
}

// Create singleton instance
const macroStorage = new MacroStorage();

// Export for use in other scripts
if (typeof window !== 'undefined') {
    window.MacroStorage = MacroStorage;
    window.macroStorage = macroStorage;
}
