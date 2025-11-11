'use client'

import { useState, useEffect, useRef } from 'react'

interface Message {
    role: 'user' | 'assistant'
    content: string
}

interface Model {
    name: string
    modified_at?: string
    size?: number
}

export default function Chat() {
    const [messages, setMessages] = useState<Message[]>([])
    const [input, setInput] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [models, setModels] = useState<Model[]>([])
    const [selectedModel, setSelectedModel] = useState<string>('')
    const [defaultModel, setDefaultModel] = useState<string>('')
    const [useMCP, setUseMCP] = useState(true)
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Fetch available models on component mount
    useEffect(() => {
        fetchModels()
    }, [])


    // Scroll to bottom when messages change
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    const fetchModels = async () => {
        try {
            const response = await fetch('/api/models')
            if (response.ok) {
                const data = await response.json()
                const fetchedModels = data.models || []
                const fetchedDefaultModel = data.defaultModel || ''

                setModels(fetchedModels)
                setDefaultModel(fetchedDefaultModel)

                // Set selected model if not already set
                if (fetchedModels.length > 0) {
                    const modelToSelect = fetchedDefaultModel || fetchedModels[0].name
                    setSelectedModel((prev) => {
                        // Only update if previous is empty or doesn't exist in the new list
                        if (!prev || !fetchedModels.find((m: Model) => m.name === prev)) {
                            console.log('Setting default model to:', modelToSelect)
                            return modelToSelect
                        }
                        return prev
                    })
                }
            } else {
                console.error('Failed to fetch models')
            }
        } catch (error) {
            console.error('Error fetching models:', error)
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!input.trim() || isLoading || !selectedModel) {
            if (!selectedModel) {
                alert('Please select a model first')
            }
            return
        }

        const userMessage: Message = { role: 'user', content: input }
        setMessages((prev) => [...prev, userMessage])
        setInput('')
        setIsLoading(true)

        try {
            const requestBody = {
                messages: [...messages, userMessage],
                model: selectedModel,
                useMCP,
            }

            console.log('Sending chat request with model:', selectedModel)

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            })

            if (!response.ok) {
                const errorData = await response.json()
                let errorContent = `Error: ${errorData.error || 'Failed to get response'}`

                // Add helpful suggestions and details
                if (errorData.suggestion) {
                    errorContent += `\n\n💡 Suggestion: ${errorData.suggestion}`
                }
                if (errorData.details && typeof errorData.details === 'string') {
                    errorContent += `\n\nDetails: ${errorData.details}`
                }
                if (errorData.model) {
                    errorContent += `\n\nModel: ${errorData.model}`
                }

                const errorMessage: Message = {
                    role: 'assistant',
                    content: errorContent,
                }
                setMessages((prev) => [...prev, errorMessage])
                return
            }

            const data = await response.json()
            const assistantMessage: Message = {
                role: 'assistant',
                content: data.message || 'No response from model',
            }
            setMessages((prev) => [...prev, assistantMessage])
        } catch (error) {
            console.error('Error sending message:', error)
            const errorContent = `Error: ${error instanceof Error ? error.message : 'Failed to get response'}\n\n💡 Make sure Ollama is running: ollama serve`

            const errorMessage: Message = {
                role: 'assistant',
                content: errorContent,
            }
            setMessages((prev) => [...prev, errorMessage])
        } finally {
            setIsLoading(false)
        }
    }

    const formatModelSize = (size?: number): string => {
        if (!size) return ''
        const GB = size / (1024 * 1024 * 1024)
        return `${GB.toFixed(2)} GB`
    }

    return (
        <div className="flex flex-col h-screen bg-gray-50 dark:bg-gray-900">
            {/* Header */}
            <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4">
                <div className="max-w-4xl mx-auto flex items-center justify-between">
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        KDB-X Chat with Ollama
                    </h1>
                    <div className="flex items-center gap-4">
                        {/* Model Selector */}
                        <div className="flex items-center gap-2">
                            <label
                                htmlFor="model-select"
                                className="text-sm font-medium text-gray-700 dark:text-gray-300"
                            >
                                Model:
                            </label>
                            <select
                                id="model-select"
                                value={selectedModel}
                                onChange={(e) => {
                                    const newModel = e.target.value
                                    console.log('Model changed to:', newModel)
                                    setSelectedModel(newModel)
                                }}
                                className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                disabled={isLoading}
                            >
                                {models.length === 0 ? (
                                    <option value="">No models available</option>
                                ) : (
                                    models.map((model) => (
                                        <option key={model.name} value={model.name}>
                                            {model.name} {model.size ? `(${formatModelSize(model.size)})` : ''}
                                        </option>
                                    ))
                                )}
                            </select>
                            <button
                                onClick={fetchModels}
                                className="px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-md transition-colors"
                                title="Refresh models"
                            >
                                🔄
                            </button>
                        </div>
                        {/* MCP Toggle */}
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={useMCP}
                                onChange={(e) => setUseMCP(e.target.checked)}
                                className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                                disabled={isLoading}
                            />
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Enable KDB-X MCP
                            </span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4">
                <div className="max-w-4xl mx-auto space-y-4">
                    {messages.length === 0 && (
                        <div className="text-center text-gray-500 dark:text-gray-400 mt-12">
                            <p className="text-lg mb-2">Start a conversation</p>
                            <p className="text-sm">
                                Select a model and start chatting. Enable KDB-X MCP to interact with your database.
                            </p>
                        </div>
                    )}
                    {messages.map((message, index) => (
                        <div
                            key={index}
                            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'
                                }`}
                        >
                            <div
                                className={`max-w-3xl rounded-lg px-4 py-2 ${message.role === 'user'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-700'
                                    }`}
                            >
                                <div className="text-sm font-medium mb-1 opacity-70">
                                    {message.role === 'user' ? 'You' : 'Assistant'}
                                </div>
                                <div className="whitespace-pre-wrap">{message.content}</div>
                            </div>
                        </div>
                    ))}
                    {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-2">
                                <div className="flex items-center gap-2">
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900 dark:border-white"></div>
                                    <span className="text-sm text-gray-600 dark:text-gray-400">
                                        Thinking...
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
            </div>

            {/* Input */}
            <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4">
                <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Type your message..."
                            className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            disabled={isLoading}
                        />
                        <button
                            type="submit"
                            disabled={isLoading || !input.trim() || !selectedModel}
                            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                        >
                            Send
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

