/**
 * Macro Execution Engine
 * Handles the execution of macros with variable resolution
 */

class MacroEngine {
    constructor() {
        this.isExecuting = false;
        this.currentMacro = null;
        this.currentElement = null;
        
        // Bind methods
        this.handleExecuteJS = this.handleExecuteJS.bind(this);
        
        this.initialize();
    }

    initialize() {
        // Listen for JS macro execution events
        document.addEventListener('macroExecuteJS', this.handleExecuteJS);
    }

    async handleExecuteJS(event) {
        const { macro, element } = event.detail;
        await this.executeJSMacro(macro, element);
    }

    async executeJSMacro(macro, targetElement) {
        if (this.isExecuting) {
            console.warn('Macro execution already in progress');
            return false;
        }

        this.isExecuting = true;
        this.currentMacro = macro;
        this.currentElement = targetElement;

        try {
            // Check if macro has variables that need resolution
            if (macro.variables && macro.variables.length > 0) {
                const variableValues = await this.collectVariableValues(macro.variables);
                if (variableValues === null) {
                    // User cancelled variable collection
                    return false;
                }
                
                // Execute macro with resolved variables
                await macro.execute(targetElement, variableValues);
            } else {
                // Execute macro without variables
                await macro.execute(targetElement);
            }

            // Save macro usage
            await macroStorage.saveMacro(macro);
            
            return true;
        } catch (error) {
            console.error('Error executing JSMacro:', error);
            this.showError('Error executing macro: ' + error.message);
            return false;
        } finally {
            this.isExecuting = false;
            this.currentMacro = null;
            this.currentElement = null;
        }
    }

    async collectVariableValues(variables) {
        const values = {};
        
        for (const variable of variables) {
            try {
                const value = await this.collectSingleVariable(variable);
                if (value === null) {
                    // User cancelled
                    return null;
                }
                values[variable.name] = value;
            } catch (error) {
                console.error('Error collecting variable:', variable.name, error);
                this.showError(`Error collecting variable "${variable.name}": ${error.message}`);
                return null;
            }
        }
        
        return values;
    }

    async collectSingleVariable(variable) {
        switch (variable.type) {
            case 'input':
                return await this.collectInputVariable(variable);
            case 'options':
                return await this.collectOptionsVariable(variable);
            case 'dom':
                return await this.collectDOMVariable(variable);
            default:
                throw new Error('Unknown variable type: ' + variable.type);
        }
    }

    async collectInputVariable(variable) {
        return new Promise((resolve) => {
            const modal = this.createVariableModal(variable, (value) => {
                resolve(value);
                this.removeModal(modal);
            }, () => {
                resolve(null);
                this.removeModal(modal);
            });
            
            document.body.appendChild(modal);
            
            // Focus the input
            const input = modal.querySelector('input, textarea');
            if (input) {
                setTimeout(() => input.focus(), 100);
            }
        });
    }

    async collectOptionsVariable(variable) {
        return new Promise((resolve) => {
            const modal = this.createVariableModal(variable, (value) => {
                resolve(value);
                this.removeModal(modal);
            }, () => {
                resolve(null);
                this.removeModal(modal);
            });
            
            document.body.appendChild(modal);
        });
    }

    async collectDOMVariable(variable) {
        // For DOM variables, try to resolve automatically first
        try {
            const value = await variable.resolveDOMValue({});
            if (value && value !== variable.config.fallback) {
                return value;
            }
        } catch (error) {
            console.warn('Auto-resolution failed for DOM variable:', variable.name);
        }

        // If auto-resolution fails, show selector UI
        return new Promise((resolve) => {
            const modal = this.createDOMSelectorModal(variable, (value) => {
                resolve(value);
                this.removeModal(modal);
            }, () => {
                resolve(variable.config.fallback || '');
                this.removeModal(modal);
            });
            
            document.body.appendChild(modal);
        });
    }

    createVariableModal(variable, onSubmit, onCancel) {
        const modal = document.createElement('div');
        modal.className = 'jsmacro-variable-modal jsmacro-ui-element';
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            z-index: 2147483647;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        `;

        const content = document.createElement('div');
        content.style.cssText = `
            background: white;
            border-radius: 8px;
            padding: 24px;
            max-width: 400px;
            width: 90%;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
        `;

        const title = document.createElement('h3');
        title.textContent = variable.config.prompt || `Enter value for ${variable.name}:`;
        title.style.cssText = `
            margin: 0 0 16px 0;
            color: #333;
            font-size: 16px;
        `;

        let inputElement;
        if (variable.type === 'input') {
            inputElement = document.createElement('input');
            inputElement.type = 'text';
            inputElement.placeholder = variable.config.placeholder || '';
            inputElement.value = variable.config.defaultValue || '';
        } else if (variable.type === 'options') {
            inputElement = document.createElement('select');
            variable.config.options.forEach(option => {
                const optionElement = document.createElement('option');
                optionElement.value = option;
                optionElement.textContent = option;
                inputElement.appendChild(optionElement);
            });
        }

        inputElement.style.cssText = `
            width: 100%;
            padding: 8px 12px;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 14px;
            margin-bottom: 16px;
            box-sizing: border-box;
        `;

        const buttons = document.createElement('div');
        buttons.style.cssText = `
            display: flex;
            gap: 8px;
            justify-content: flex-end;
        `;

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText = `
            padding: 8px 16px;
            border: 1px solid #ddd;
            background: white;
            border-radius: 4px;
            cursor: pointer;
        `;
        cancelBtn.onclick = onCancel;

        const submitBtn = document.createElement('button');
        submitBtn.textContent = 'OK';
        submitBtn.style.cssText = `
            padding: 8px 16px;
            border: none;
            background: #007bff;
            color: white;
            border-radius: 4px;
            cursor: pointer;
        `;
        submitBtn.onclick = () => onSubmit(inputElement.value);

        // Handle Enter key
        inputElement.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                onSubmit(inputElement.value);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                onCancel();
            }
        });

        buttons.appendChild(cancelBtn);
        buttons.appendChild(submitBtn);

        content.appendChild(title);
        content.appendChild(inputElement);
        content.appendChild(buttons);
        modal.appendChild(content);

        // Close on backdrop click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                onCancel();
            }
        });

        return modal;
    }

    createDOMSelectorModal(variable, onSubmit, onCancel) {
        const modal = document.createElement('div');
        modal.className = 'jsmacro-variable-modal jsmacro-ui-element';
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            z-index: 2147483647;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        `;

        const content = document.createElement('div');
        content.style.cssText = `
            background: white;
            border-radius: 8px;
            padding: 24px;
            max-width: 500px;
            width: 90%;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
        `;

        const title = document.createElement('h3');
        title.textContent = `Select element for ${variable.name}`;
        title.style.cssText = `
            margin: 0 0 16px 0;
            color: #333;
            font-size: 16px;
        `;

        const description = document.createElement('p');
        description.textContent = 'Click on an element on the page to select it, or enter a CSS selector manually.';
        description.style.cssText = `
            margin: 0 0 16px 0;
            color: #666;
            font-size: 14px;
        `;

        const selectorInput = document.createElement('input');
        selectorInput.type = 'text';
        selectorInput.placeholder = 'CSS selector (e.g., #header, .main-content)';
        selectorInput.value = variable.config.selector || '';
        selectorInput.style.cssText = `
            width: 100%;
            padding: 8px 12px;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 14px;
            margin-bottom: 16px;
            box-sizing: border-box;
        `;

        const previewDiv = document.createElement('div');
        previewDiv.style.cssText = `
            padding: 8px 12px;
            border: 1px solid #ddd;
            border-radius: 4px;
            background: #f8f9fa;
            margin-bottom: 16px;
            min-height: 20px;
            font-size: 12px;
            color: #666;
        `;
        previewDiv.textContent = 'Preview will appear here...';

        // Update preview when selector changes
        selectorInput.addEventListener('input', () => {
            const selector = selectorInput.value.trim();
            if (selector) {
                try {
                    const element = document.querySelector(selector);
                    if (element) {
                        const value = this.getElementValue(element, variable.config.attribute);
                        previewDiv.textContent = `Found: ${value.substring(0, 100)}${value.length > 100 ? '...' : ''}`;
                        previewDiv.style.color = '#28a745';
                    } else {
                        previewDiv.textContent = 'No element found with this selector';
                        previewDiv.style.color = '#dc3545';
                    }
                } catch (error) {
                    previewDiv.textContent = 'Invalid selector';
                    previewDiv.style.color = '#dc3545';
                }
            } else {
                previewDiv.textContent = 'Preview will appear here...';
                previewDiv.style.color = '#666';
            }
        });

        const buttons = document.createElement('div');
        buttons.style.cssText = `
            display: flex;
            gap: 8px;
            justify-content: flex-end;
        `;

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText = `
            padding: 8px 16px;
            border: 1px solid #ddd;
            background: white;
            border-radius: 4px;
            cursor: pointer;
        `;
        cancelBtn.onclick = onCancel;

        const submitBtn = document.createElement('button');
        submitBtn.textContent = 'Use This Element';
        submitBtn.style.cssText = `
            padding: 8px 16px;
            border: none;
            background: #007bff;
            color: white;
            border-radius: 4px;
            cursor: pointer;
        `;
        submitBtn.onclick = () => {
            const selector = selectorInput.value.trim();
            if (selector) {
                try {
                    const element = document.querySelector(selector);
                    if (element) {
                        const value = this.getElementValue(element, variable.config.attribute);
                        onSubmit(value);
                    } else {
                        onSubmit(variable.config.fallback || '');
                    }
                } catch (error) {
                    onSubmit(variable.config.fallback || '');
                }
            } else {
                onSubmit(variable.config.fallback || '');
            }
        };

        buttons.appendChild(cancelBtn);
        buttons.appendChild(submitBtn);

        content.appendChild(title);
        content.appendChild(description);
        content.appendChild(selectorInput);
        content.appendChild(previewDiv);
        content.appendChild(buttons);
        modal.appendChild(content);

        // Close on backdrop click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                onCancel();
            }
        });

        // Trigger initial preview
        if (selectorInput.value) {
            selectorInput.dispatchEvent(new Event('input'));
        }

        return modal;
    }

    getElementValue(element, attribute) {
        switch (attribute) {
            case 'innerText':
                return element.innerText || '';
            case 'value':
                return element.value || '';
            default:
                return element.getAttribute(attribute) || '';
        }
    }

    removeModal(modal) {
        if (modal && modal.parentNode) {
            modal.parentNode.removeChild(modal);
        }
    }

    showError(message) {
        // Simple error notification
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #dc3545;
            color: white;
            padding: 12px 16px;
            border-radius: 4px;
            z-index: 2147483647;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 14px;
            max-width: 300px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);
    }

    destroy() {
        document.removeEventListener('macroExecuteJS', this.handleExecuteJS);
    }
}

// Create singleton instance
const macroEngine = new MacroEngine();

// Export for use in other scripts
if (typeof window !== 'undefined') {
    window.MacroEngine = MacroEngine;
    window.macroEngine = macroEngine;
}
