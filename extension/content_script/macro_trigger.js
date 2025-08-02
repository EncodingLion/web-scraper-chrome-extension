/**
 * Macro Trigger Detection System
 * Detects // trigger in input fields and manages trigger state
 */

class MacroTrigger {
    constructor() {
        this.triggerSequence = '//';
        this.isActive = false;
        this.currentElement = null;
        this.triggerPosition = -1;
        this.debounceTimeout = null;
        this.debounceDelay = 100;
        this.listeners = new Map();
        
        // Bind methods
        this.handleInput = this.handleInput.bind(this);
        this.handleKeyDown = this.handleKeyDown.bind(this);
        this.handleFocus = this.handleFocus.bind(this);
        this.handleBlur = this.handleBlur.bind(this);
        this.handleClick = this.handleClick.bind(this);
        
        this.initialize();
    }

    initialize() {
        // Add global event listeners
        document.addEventListener('input', this.handleInput, true);
        document.addEventListener('keydown', this.handleKeyDown, true);
        document.addEventListener('focus', this.handleFocus, true);
        document.addEventListener('blur', this.handleBlur, true);
        document.addEventListener('click', this.handleClick, true);
        
        // Handle dynamically added elements
        this.observeDOM();
    }

    observeDOM() {
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        this.processNewElement(node);
                    }
                });
            });
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    processNewElement(element) {
        // Check if the element itself is an input
        if (this.isInputElement(element)) {
            this.setupElementListeners(element);
        }
        
        // Check for input elements within the added element
        const inputs = element.querySelectorAll('input, textarea, [contenteditable="true"]');
        inputs.forEach(input => this.setupElementListeners(input));
    }

    setupElementListeners(element) {
        if (element.dataset.macroTriggerSetup) return;
        element.dataset.macroTriggerSetup = 'true';
        
        // Store listeners for cleanup
        const listeners = {
            input: (e) => this.handleInput(e),
            keydown: (e) => this.handleKeyDown(e),
            focus: (e) => this.handleFocus(e),
            blur: (e) => this.handleBlur(e)
        };
        
        Object.entries(listeners).forEach(([event, handler]) => {
            element.addEventListener(event, handler);
        });
        
        this.listeners.set(element, listeners);
    }

    isInputElement(element) {
        if (!element || !element.tagName) return false;
        
        const tagName = element.tagName.toLowerCase();
        
        // Standard input elements
        if (tagName === 'input') {
            const type = element.type.toLowerCase();
            return ['text', 'email', 'password', 'search', 'url', 'tel'].includes(type);
        }
        
        // Textarea
        if (tagName === 'textarea') return true;
        
        // Contenteditable elements
        if (element.contentEditable === 'true') return true;
        
        // Some rich text editors
        if (element.classList.contains('ql-editor') || // Quill
            element.classList.contains('DraftEditor-editorContainer') || // Draft.js
            element.classList.contains('notranslate') && element.getAttribute('role') === 'textbox') { // Various editors
            return true;
        }
        
        return false;
    }

    handleInput(event) {
        const element = event.target;
        if (!this.isInputElement(element)) return;
        
        clearTimeout(this.debounceTimeout);
        this.debounceTimeout = setTimeout(() => {
            this.checkForTrigger(element);
        }, this.debounceDelay);
    }

    handleKeyDown(event) {
        const element = event.target;
        if (!this.isInputElement(element)) return;
        
        // Handle escape key to cancel trigger
        if (event.key === 'Escape' && this.isActive) {
            this.cancelTrigger();
            event.preventDefault();
            return;
        }
        
        // Handle arrow keys and other navigation
        if (this.isActive && ['ArrowUp', 'ArrowDown', 'Enter', 'Tab'].includes(event.key)) {
            // Let the floating UI handle these
            const customEvent = new CustomEvent('macroTriggerKeyDown', {
                detail: { key: event.key, originalEvent: event }
            });
            document.dispatchEvent(customEvent);
        }
    }

    handleFocus(event) {
        const element = event.target;
        if (this.isInputElement(element)) {
            this.currentElement = element;
        }
    }

    handleBlur(event) {
        const element = event.target;
        if (element === this.currentElement) {
            // Delay clearing to allow for UI interactions
            setTimeout(() => {
                if (document.activeElement !== element && !this.isUIFocused()) {
                    this.cancelTrigger();
                }
            }, 100);
        }
    }

    handleClick(event) {
        // Cancel trigger if clicking outside input or UI
        if (this.isActive && !this.isInputElement(event.target) && !this.isUIElement(event.target)) {
            this.cancelTrigger();
        }
    }

    checkForTrigger(element) {
        const value = this.getElementValue(element);
        const cursorPos = this.getCursorPosition(element);
        
        if (cursorPos < this.triggerSequence.length) return;
        
        // Check if trigger sequence exists before cursor
        const beforeCursor = value.substring(0, cursorPos);
        const triggerIndex = beforeCursor.lastIndexOf(this.triggerSequence);
        
        if (triggerIndex !== -1) {
            // Check if trigger is at word boundary or start of input
            const charBeforeTrigger = triggerIndex > 0 ? beforeCursor[triggerIndex - 1] : ' ';
            const isWordBoundary = /\s/.test(charBeforeTrigger) || triggerIndex === 0;
            
            if (isWordBoundary) {
                // Check if there's text after trigger (for filtering)
                const afterTrigger = beforeCursor.substring(triggerIndex + this.triggerSequence.length);
                const hasSpaceAfter = afterTrigger.includes(' ');
                
                if (!hasSpaceAfter) {
                    this.activateTrigger(element, triggerIndex, afterTrigger);
                    return;
                }
            }
        }
        
        // No valid trigger found, cancel if active
        if (this.isActive) {
            this.cancelTrigger();
        }
    }

    activateTrigger(element, position, query = '') {
        if (this.isActive && this.currentElement === element && this.triggerPosition === position) {
            // Update query if trigger is already active
            this.updateTriggerQuery(query);
            return;
        }
        
        this.isActive = true;
        this.currentElement = element;
        this.triggerPosition = position;
        
        // Get cursor position for UI positioning
        const cursorCoords = this.getCursorCoordinates(element);
        
        // Dispatch trigger activated event
        const event = new CustomEvent('macroTriggerActivated', {
            detail: {
                element,
                position,
                query,
                coordinates: cursorCoords
            }
        });
        document.dispatchEvent(event);
    }

    updateTriggerQuery(query) {
        if (!this.isActive) return;
        
        const event = new CustomEvent('macroTriggerQueryUpdated', {
            detail: { query }
        });
        document.dispatchEvent(event);
    }

    cancelTrigger() {
        if (!this.isActive) return;
        
        this.isActive = false;
        const element = this.currentElement;
        this.currentElement = null;
        this.triggerPosition = -1;
        
        const event = new CustomEvent('macroTriggerCancelled', {
            detail: { element }
        });
        document.dispatchEvent(event);
    }

    executeMacro(macro) {
        if (!this.isActive || !this.currentElement) return false;
        
        try {
            // Remove trigger sequence from input
            this.removeTriggerSequence();
            
            // Execute the macro
            if (macro.type === 'text') {
                macro.execute(this.currentElement);
            } else if (macro.type === 'js') {
                // JSMacros will be handled by the MacroEngine
                const event = new CustomEvent('macroExecuteJS', {
                    detail: { macro, element: this.currentElement }
                });
                document.dispatchEvent(event);
            }
            
            this.cancelTrigger();
            return true;
        } catch (error) {
            console.error('Error executing macro:', error);
            this.cancelTrigger();
            return false;
        }
    }

    removeTriggerSequence() {
        if (!this.currentElement || this.triggerPosition === -1) return;
        
        const value = this.getElementValue(this.currentElement);
        const cursorPos = this.getCursorPosition(this.currentElement);
        
        // Calculate the full trigger text to remove (// + query)
        const beforeCursor = value.substring(0, cursorPos);
        const afterTrigger = beforeCursor.substring(this.triggerPosition + this.triggerSequence.length);
        
        const newValue = value.substring(0, this.triggerPosition) + value.substring(cursorPos);
        this.setElementValue(this.currentElement, newValue);
        
        // Set cursor position
        this.setCursorPosition(this.currentElement, this.triggerPosition);
    }

    getElementValue(element) {
        if (element.contentEditable === 'true') {
            return element.innerText || element.textContent || '';
        }
        return element.value || '';
    }

    setElementValue(element, value) {
        if (element.contentEditable === 'true') {
            element.innerText = value;
        } else {
            element.value = value;
        }
        
        // Trigger input event
        element.dispatchEvent(new Event('input', { bubbles: true }));
    }

    getCursorPosition(element) {
        if (element.contentEditable === 'true') {
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
                const range = selection.getRangeAt(0);
                return range.startOffset;
            }
            return 0;
        }
        return element.selectionStart || 0;
    }

    setCursorPosition(element, position) {
        if (element.contentEditable === 'true') {
            const range = document.createRange();
            const selection = window.getSelection();
            
            if (element.firstChild) {
                range.setStart(element.firstChild, Math.min(position, element.firstChild.textContent.length));
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        } else {
            element.setSelectionRange(position, position);
        }
    }

    getCursorCoordinates(element) {
        try {
            if (element.contentEditable === 'true') {
                const selection = window.getSelection();
                if (selection.rangeCount > 0) {
                    const range = selection.getRangeAt(0);
                    const rect = range.getBoundingClientRect();
                    return {
                        x: rect.left,
                        y: rect.bottom,
                        width: rect.width,
                        height: rect.height
                    };
                }
            } else {
                // For input/textarea elements, create a temporary span to measure
                const coords = this.getCaretCoordinates(element, element.selectionStart);
                const rect = element.getBoundingClientRect();
                return {
                    x: rect.left + coords.left,
                    y: rect.top + coords.top + coords.height,
                    width: 0,
                    height: coords.height
                };
            }
        } catch (error) {
            console.warn('Error getting cursor coordinates:', error);
        }
        
        // Fallback to element position
        const rect = element.getBoundingClientRect();
        return {
            x: rect.left,
            y: rect.bottom,
            width: rect.width,
            height: rect.height
        };
    }

    // Helper method to get caret coordinates in input/textarea
    getCaretCoordinates(element, position) {
        const div = document.createElement('div');
        const style = getComputedStyle(element);
        
        // Copy styles
        ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 
         'padding', 'border', 'boxSizing'].forEach(prop => {
            div.style[prop] = style[prop];
        });
        
        div.style.position = 'absolute';
        div.style.visibility = 'hidden';
        div.style.whiteSpace = 'pre-wrap';
        div.style.wordWrap = 'break-word';
        
        const text = element.value.substring(0, position);
        div.textContent = text;
        
        const span = document.createElement('span');
        span.textContent = element.value.substring(position) || '.';
        div.appendChild(span);
        
        document.body.appendChild(div);
        
        const coordinates = {
            left: span.offsetLeft,
            top: span.offsetTop,
            height: span.offsetHeight
        };
        
        document.body.removeChild(div);
        return coordinates;
    }

    isUIFocused() {
        const activeElement = document.activeElement;
        return activeElement && this.isUIElement(activeElement);
    }

    isUIElement(element) {
        // Check if element is part of the macro UI
        return element && (
            element.closest('.jsmacro-floating-ui') ||
            element.closest('.jsmacro-variable-form') ||
            element.closest('.jsmacro-creator') ||
            element.classList.contains('jsmacro-ui-element')
        );
    }

    destroy() {
        // Remove global listeners
        document.removeEventListener('input', this.handleInput, true);
        document.removeEventListener('keydown', this.handleKeyDown, true);
        document.removeEventListener('focus', this.handleFocus, true);
        document.removeEventListener('blur', this.handleBlur, true);
        document.removeEventListener('click', this.handleClick, true);
        
        // Remove element-specific listeners
        this.listeners.forEach((listeners, element) => {
            Object.entries(listeners).forEach(([event, handler]) => {
                element.removeEventListener(event, handler);
            });
        });
        this.listeners.clear();
        
        clearTimeout(this.debounceTimeout);
    }
}

// Create singleton instance
const macroTrigger = new MacroTrigger();

// Export for use in other scripts
if (typeof window !== 'undefined') {
    window.MacroTrigger = MacroTrigger;
    window.macroTrigger = macroTrigger;
}
