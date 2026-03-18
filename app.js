const GEMINI_API_KEY = 'Google gemini API here'; 
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

document.addEventListener('DOMContentLoaded', () => {
    // Add Showdown markdown converter
    const converter = typeof showdown !== 'undefined' ? new showdown.Converter({
        tables: true,
        simplifiedAutoLink: true,
        strikethrough: true,
        tasklists: true
    }) : null;
    
    // Get DOM elements
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatContainer = document.getElementById('chat-container');
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabViews = document.querySelectorAll('.tab-view');
    const clearChatBtn = document.getElementById('clear-chat');
    const clearHistoryBtn = document.getElementById('clear-history');
    const themeToggle = document.querySelector('.theme-toggle');
    const typingIndicator = document.createElement('div');
    
    // Set up typing indicator
    typingIndicator.className = 'typing-indicator';
    typingIndicator.innerHTML = `<span></span><span></span><span></span>`;
    
    // Initialize conversation storage
    let activeConversationId = generateId();
    let conversations = loadConversations();
    let chatHistory = [];
    
    // Add welcome message
    addBotMessage("Hi there! I'm your fact-checking assistant powered by Gemini AI. Share any statement, and I'll help verify its accuracy for you.");
    
    // Tab navigation
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            switchTab(tabName);
        });
    });
    
    // Theme toggling
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
        
        // Check for saved theme preference
        const isDarkMode = localStorage.getItem('darkMode') === 'true';
        if (isDarkMode) {
            document.body.classList.add('dark-mode');
            themeToggle.innerHTML = '<i class="fas fa-sun"></i>';
        }
    }
    
    // Clear chat button
    if (clearChatBtn) {
        clearChatBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to clear this conversation?')) {
                chatContainer.innerHTML = '';
                chatHistory = [];
                
                // Create a new conversation
                activeConversationId = generateId();
                
                // Add welcome message again
                addBotMessage("Let's start fresh! Share any statement, and I'll help verify its accuracy for you.");
            }
        });
    }
    
    // Clear all history button
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to clear all conversation history? This cannot be undone.')) {
                // Clear all conversations except active one
                const currentConvo = conversations[activeConversationId];
                conversations = {};
                if (currentConvo) {
                    conversations[activeConversationId] = currentConvo;
                }
                
                // Save to local storage
                localStorage.setItem('factbot-conversations', JSON.stringify(conversations));
                
                // Update history display
                displayHistory();
            }
        });
    }
    
    // Chat form submission
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const userMessage = chatInput.value.trim();
        if (!userMessage) return;
        
        // Add user message to chat
        addUserMessage(userMessage);
        
        // Clear input
        chatInput.value = '';
        chatInput.style.height = 'auto';
        
        // Show typing indicator
        chatContainer.appendChild(typingIndicator);
        scrollToBottom();
        
        try {
            // Add message to history
            chatHistory.push({ role: 'user', content: userMessage });
            
            // Get AI response
            const factCheckResult = await checkFacts(userMessage);
            
            // Remove typing indicator
            if (typingIndicator.parentNode === chatContainer) {
                chatContainer.removeChild(typingIndicator);
            }
            
            // Add AI response to chat
            addBotMessage(factCheckResult);
            
            // Add to chat history
            chatHistory.push({ role: 'assistant', content: factCheckResult });
            
            // Save conversation to local storage
            saveCurrentConversation();
            
            // Limit history length to maintain performance
            if (chatHistory.length > 10) {
                chatHistory.splice(0, 2); // Remove oldest exchange
            }
        } catch (error) {
            // Remove typing indicator
            if (typingIndicator.parentNode === chatContainer) {
                chatContainer.removeChild(typingIndicator);
            }
            
            // Show error as a bot message
            addBotMessage(`Sorry, I encountered an error: ${error.message}. Please try again.`);
        }
    });
    
    // Auto-resize textarea as user types
    chatInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight < 150) ? `${this.scrollHeight}px` : '150px';
    });
    
    // Display conversation history
    function displayHistory() {
        const historyContainer = document.getElementById('history-container');
        if (!historyContainer) return;
        
        // Clear current history
        historyContainer.innerHTML = '';
        
        // Get sorted conversations (newest first)
        const sortedConvos = Object.entries(conversations)
            .filter(([id, _]) => id !== activeConversationId)
            .sort(([_, a], [__, b]) => b.lastUpdated - a.lastUpdated);
        
        // Show empty state if no history
        if (sortedConvos.length === 0) {
            historyContainer.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-history"></i>
                    <h3>No conversation history yet</h3>
                    <p>Your previous conversations will appear here</p>
                </div>
            `;
            return;
        }
        
        // Create history cards
        sortedConvos.forEach(([id, convo]) => {
            // Find the first user message for the title
            let title = "New Conversation";
            let preview = "";
            
            for (const msg of convo.messages) {
                if (msg.role === 'user' && !title || title === "New Conversation") {
                    title = msg.content;
                    if (title.length > 40) {
                        title = title.substring(0, 40) + "...";
                    }
                }
                
                if (msg.role === 'assistant' && !preview) {
                    preview = msg.content;
                    if (preview.length > 100) {
                        preview = preview.substring(0, 100) + "...";
                    }
                }
                
                if (title !== "New Conversation" && preview) break;
            }
            
            const date = new Date(convo.lastUpdated);
            const formattedDate = date.toLocaleDateString() + ' ' + 
                                 date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            
            const card = document.createElement('div');
            card.className = 'history-card';
            card.innerHTML = `
                <div class="history-card-header">
                    <div class="history-title">${title}</div>
                    <div class="history-date">${formattedDate}</div>
                </div>
                <div class="history-preview">${preview}</div>
                <div class="history-actions">
                    <button class="history-btn delete-btn" data-id="${id}" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                    <button class="history-btn view-btn" data-id="${id}" title="View conversation">
                        <i class="fas fa-eye"></i>
                    </button>
                </div>
            `;
            
            historyContainer.appendChild(card);
            
            // Add click handler for the whole card
            card.addEventListener('click', (e) => {
                // Don't trigger if clicking on buttons
                if (!e.target.closest('.history-btn')) {
                    loadConversation(id);
                }
            });
        });
        
        // Add event listeners for buttons
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                deleteConversation(id);
            });
        });
        
        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                loadConversation(id);
            });
        });
    }
    
    // Load a conversation from history
    function loadConversation(conversationId) {
        if (!conversations[conversationId]) return;
        
        // Save current conversation first if it has messages
        if (chatHistory.length > 0) {
            saveCurrentConversation();
        }
        
        // Set the active conversation ID
        activeConversationId = conversationId;
        
        // Clear the chat container and chat history
        chatContainer.innerHTML = '';
        chatHistory = [];
        
        // Load conversation messages
        const conversation = conversations[conversationId];
        
        // Add messages from conversation history
        for (const message of conversation.messages) {
            if (message.role === 'user') {
                addUserMessage(message.content, false);
            } else {
                addBotMessage(message.content, false);
            }
            
            // Also update the chat history array
            chatHistory.push({
                role: message.role,
                content: message.content
            });
        }
        
        // Switch to chat tab
        switchTab('chat');
    }
    
    // Delete a conversation
    function deleteConversation(conversationId) {
        if (!conversations[conversationId]) return;
        
        if (confirm('Are you sure you want to delete this conversation?')) {
            // Delete the conversation
            delete conversations[conversationId];
            
            // Save updated conversations
            localStorage.setItem('factbot-conversations', JSON.stringify(conversations));
            
            // Refresh history display
            displayHistory();
        }
    }
    
    // Switch active tab
    function switchTab(tabName) {
        // Update nav buttons
        navButtons.forEach(btn => {
            if (btn.getAttribute('data-tab') === tabName) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        
        // Update tab views
        tabViews.forEach(view => {
            if (view.id === `${tabName}-view`) {
                view.classList.add('active');
                
                // Special handling for history tab
                if (tabName === 'history') {
                    // Save current conversation before switching
                    saveCurrentConversation();
                    displayHistory();
                }
            } else {
                view.classList.remove('active');
            }
        });
    }
    
    // Toggle between light and dark mode
    function toggleTheme() {
        const isDarkMode = document.body.classList.toggle('dark-mode');
        
        // Update button icon
        themeToggle.innerHTML = isDarkMode ? 
            '<i class="fas fa-sun"></i>' : 
            '<i class="fas fa-moon"></i>';
            
        // Save preference
        localStorage.setItem('darkMode', isDarkMode);
    }

    async function checkFacts(statement) {
        const prompt = `
            You are a friendly, conversational fact-checking assistant. Please analyze the following statement:

            "${statement}"

            Respond in a casual, chatbot-like manner but still include these components:
            1) VERDICT: Choose one of [TRUE, FALSE, PARTLY TRUE, NEEDS CONTEXT, UNVERIFIABLE]
            2) EXPLANATION: A brief explanation of your verdict.
            3) EVIDENCE: Key facts, dates, and references that support your analysis.
            
            Format your response using Markdown for better readability. Use:
            - Heading level 3 (###) for section titles
            - Bold for important points
            - Bullet points for lists
            - Links to sources if applicable
            
            Be conversational but thorough.
        `;

        const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [
                    {
                        parts: [
                            { text: prompt }
                        ]
                    }
                ]
            })
        });

        if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();
        return data.candidates[0].content.parts[0].text;
    }
    
    function addUserMessage(message, saveToHistory = true) {
        const messageElement = document.createElement('div');
        messageElement.className = 'message user-message';
        
        const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        // Escape HTML in user messages
        const escapedMessage = escapeHTML(message);
        
        messageElement.innerHTML = `
            <div class="message-content">
                <div class="message-bubble">${escapedMessage}</div>
                <div class="message-avatar">You</div>
            </div>
            <div class="message-info">${currentTime}</div>
        `;
        
        chatContainer.appendChild(messageElement);
        scrollToBottom();
        
        // If saving to history is enabled (default behavior)
        if (saveToHistory) {
            // Update the chat history
            chatHistory.push({ role: 'user', content: message });
            
            // Save to local storage
            saveCurrentConversation();
        }
    }
    
    function addBotMessage(message, saveToHistory = true) {
        const messageElement = document.createElement('div');
        messageElement.className = 'message bot-message';
        
        const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        // Process the message - convert markdown to HTML if showdown is available
        let formattedMessage;
        
        if (converter) {
            // Convert markdown to HTML
            formattedMessage = converter.makeHtml(message);
            
            // Add color to verdict keywords manually since they might be in the HTML now
            formattedMessage = highlightVerdicts(formattedMessage);
        } else {
            // If showdown is not available, do simple formatting
            formattedMessage = message
                .replace(/\n\n/g, '<br><br>')
                .replace(/\n/g, '<br>');
            
            // Highlight verdicts
            formattedMessage = highlightVerdicts(formattedMessage);
        }
        
        messageElement.innerHTML = `
            <div class="message-content">
                <div class="message-avatar">AI</div>
                <div class="message-bubble">${formattedMessage}</div>
            </div>
            <div class="message-info">${currentTime}</div>
        `;
        
        chatContainer.appendChild(messageElement);
        scrollToBottom();
        
        // Activate syntax highlighting if Prism is available
        if (window.Prism) {
            messageElement.querySelectorAll('pre code').forEach((block) => {
                Prism.highlightElement(block);
            });
        }
        
        // If saving to history is enabled (default behavior)
        if (saveToHistory) {
            // Update the chat history
            chatHistory.push({ role: 'assistant', content: message });
            
            // Save to local storage
            saveCurrentConversation();
        }
    }
    
    // Save conversation to local storage
    function saveCurrentConversation() {
        // Don't save empty conversations
        if (chatHistory.length === 0) return;
        
        // Update or create the conversation object
        conversations[activeConversationId] = {
            id: activeConversationId,
            messages: [...chatHistory],
            lastUpdated: Date.now()
        };
        
        // Save to local storage
        localStorage.setItem('factbot-conversations', JSON.stringify(conversations));
    }
    
    // Load conversations from local storage
    function loadConversations() {
        const savedConversations = localStorage.getItem('factbot-conversations');
        
        if (savedConversations) {
            try {
                return JSON.parse(savedConversations);
            } catch (e) {
                console.error('Error parsing saved conversations:', e);
            }
        }
        
        return {};
    }
    
    // Generate a unique ID for conversations
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
    
    function highlightVerdicts(text) {
        const verdicts = [
            { term: 'TRUE', class: 'verdict-true' },
            { term: 'FALSE', class: 'verdict-false' },
            { term: 'PARTLY TRUE', class: 'verdict-partly' },
            { term: 'NEEDS CONTEXT', class: 'verdict-partly' },
            { term: 'UNVERIFIABLE', class: 'verdict-partly' }
        ];
        
        let result = text;
        
        verdicts.forEach(({term, class: className}) => {
            const regex = new RegExp(`(${term})`, 'gi');
            result = result.replace(regex, `<span class="${className}">$1</span>`);
        });
        
        return result;
    }
    
    function escapeHTML(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
    
    function scrollToBottom() {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }
});
