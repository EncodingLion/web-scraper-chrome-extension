/**
 * Macro Types and Data Structures
 * Defines the core data structures for TextMacros and JSMacros
 */

// Base Macro class
class Macro {
    constructor(name, type) {
        this.id = this.generateId();
        this.name = name;
        this.type = type; // 'text' or 'js'
        this.createdAt = new Date().toISOString();
        this.updatedAt = new Date().toISOString();
        this.usageCount = 0;
        this.lastUsed = null;
    }

    generateId() {
        return 'macro_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    updateUsage() {
        this.usageCount++;
        this.lastUsed = new Date().toISOString();
        this.updatedAt = new Date().toISOString();
    }

    toJSON() {
        return {
            id: this.id,
            name: this.name,
            type: this.type,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            usageCount: this.usageCount,
            lastUsed: this.lastUsed
        };
    }
}

// TextMacro class for simple text replacement
class TextMacro extends Macro {
    constructor(name, content) {
        super(name, 'text');
        this.content = content;
    }

    execute(targetElement) {
        if (targetElement) {
            const currentValue = targetElement.value || '';
            const cursorPos = targetElement.selectionStart || currentValue.length;
            
            // Replace // with the macro content
            const beforeCursor = currentValue.substring(0, cursorPos - 2);
            const afterCursor = currentValue.substring(cursorPos);
            
            targetElement.value = beforeCursor + this.content + afterCursor;
            
            // Set cursor position after inserted text
            const newCursorPos = beforeCursor.length + this.content.length;
            targetElement.setSelectionRange(newCursorPos, newCursorPos);
            
            // Trigger input event
            targetElement.dispatchEvent(new Event('input', { bubbles: true }));
        }
        
        this.updateUsage();
        return true;
    }

    toJSON() {
        return {
            ...super.toJSON(),
            content: this.content
        };
    }
}

// Variable types for JSMacros
const VariableTypes = {
    INPUT: 'input',
    OPTIONS: 'options',
    DOM: 'dom'
};

// Variable class for JSMacro variables
class MacroVariable {
    constructor(name, type, config = {}) {
        this.name = name;
        this.type = type; // 'input', 'options', or 'dom'
        this.config = config;
        
        // Type-specific configurations
        switch (type) {
            case VariableTypes.INPUT:
                this.config.prompt = config.prompt || `Enter value for ${name}:`;
                this.config.defaultValue = config.defaultValue || '';
                this.config.placeholder = config.placeholder || '';
                break;
            case VariableTypes.OPTIONS:
                this.config.options = config.options || [];
                this.config.multiple = config.multiple || false;
                break;
            case VariableTypes.DOM:
                this.config.selector = config.selector || '';
                this.config.attribute = config.attribute || 'innerText'; // innerText, value, or attribute name
                this.config.fallback = config.fallback || '';
                break;
        }
    }

    async resolveValue(context = {}) {
        switch (this.type) {
            case VariableTypes.INPUT:
                return await this.resolveInputValue(context);
            case VariableTypes.OPTIONS:
                return await this.resolveOptionsValue(context);
            case VariableTypes.DOM:
                return await this.resolveDOMValue(context);
            default:
                return '';
        }
    }

    async resolveInputValue(context) {
        // This will be handled by the VariableResolver UI
        return context[this.name] || this.config.defaultValue;
    }

    async resolveOptionsValue(context) {
        // This will be handled by the VariableResolver UI
        return context[this.name] || (this.config.options.length > 0 ? this.config.options[0] : '');
    }

    async resolveDOMValue(context) {
        if (context[this.name]) {
            return context[this.name];
        }

        try {
            const element = document.querySelector(this.config.selector);
            if (!element) {
                return this.config.fallback;
            }

            switch (this.config.attribute) {
                case 'innerText':
                    return element.innerText || this.config.fallback;
                case 'value':
                    return element.value || this.config.fallback;
                default:
                    return element.getAttribute(this.config.attribute) || this.config.fallback;
            }
        } catch (error) {
            console.warn('Error resolving DOM variable:', error);
            return this.config.fallback;
        }
    }

    toJSON() {
        return {
            name: this.name,
            type: this.type,
            config: this.config
        };
    }
}

// JSMacro class for JavaScript execution with variables
class JSMacro extends Macro {
    constructor(name, code, variables = []) {
        super(name, 'js');
        this.code = code;
        this.variables = variables.map(v => 
            v instanceof MacroVariable ? v : new MacroVariable(v.name, v.type, v.config)
        );
    }

    async execute(targetElement, variableValues = {}) {
        try {
            // Resolve all variables
            const resolvedVariables = {};
            for (const variable of this.variables) {
                resolvedVariables[variable.name] = await variable.resolveValue(variableValues);
            }

            // Create execution context
            const context = {
                targetElement,
                variables: resolvedVariables,
                document,
                window,
                console,
                // Utility functions
                insertText: (text) => this.insertTextAtCursor(targetElement, text),
                openTab: (url) => window.open(url, '_blank'),
                selectElement: (selector) => document.querySelector(selector),
                selectElements: (selector) => document.querySelectorAll(selector)
            };

            // Execute the JavaScript code
            const func = new Function('context', `
                const { targetElement, variables, document, window, console, insertText, openTab, selectElement, selectElements } = context;
                ${this.code}
            `);

            await func(context);
            this.updateUsage();
            return true;
        } catch (error) {
            console.error('Error executing JSMacro:', error);
            throw error;
        }
    }

    insertTextAtCursor(targetElement, text) {
        if (targetElement) {
            const currentValue = targetElement.value || '';
            const cursorPos = targetElement.selectionStart || currentValue.length;
            
            // Replace // with the text
            const beforeCursor = currentValue.substring(0, cursorPos - 2);
            const afterCursor = currentValue.substring(cursorPos);
            
            targetElement.value = beforeCursor + text + afterCursor;
            
            // Set cursor position after inserted text
            const newCursorPos = beforeCursor.length + text.length;
            targetElement.setSelectionRange(newCursorPos, newCursorPos);
            
            // Trigger input event
            targetElement.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    addVariable(name, type, config = {}) {
        const variable = new MacroVariable(name, type, config);
        this.variables.push(variable);
        this.updatedAt = new Date().toISOString();
        return variable;
    }

    removeVariable(name) {
        this.variables = this.variables.filter(v => v.name !== name);
        this.updatedAt = new Date().toISOString();
    }

    getVariable(name) {
        return this.variables.find(v => v.name === name);
    }

    toJSON() {
        return {
            ...super.toJSON(),
            code: this.code,
            variables: this.variables.map(v => v.toJSON())
        };
    }
}

// Factory function to create macros from JSON
function createMacroFromJSON(data) {
    if (data.type === 'text') {
        const macro = new TextMacro(data.name, data.content);
        macro.id = data.id;
        macro.createdAt = data.createdAt;
        macro.updatedAt = data.updatedAt;
        macro.usageCount = data.usageCount || 0;
        macro.lastUsed = data.lastUsed;
        return macro;
    } else if (data.type === 'js') {
        const variables = (data.variables || []).map(v => new MacroVariable(v.name, v.type, v.config));
        const macro = new JSMacro(data.name, data.code, variables);
        macro.id = data.id;
        macro.createdAt = data.createdAt;
        macro.updatedAt = data.updatedAt;
        macro.usageCount = data.usageCount || 0;
        macro.lastUsed = data.lastUsed;
        return macro;
    }
    throw new Error('Unknown macro type: ' + data.type);
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        Macro,
        TextMacro,
        JSMacro,
        MacroVariable,
        VariableTypes,
        createMacroFromJSON
    };
}
