import { NextRequest, NextResponse } from 'next/server'
import { detectDatabaseIntent, type DatabaseIntent } from '@/lib/intent-detection'
import { callMCPTool, extractStructuredContent } from '@/lib/kdbx-mcp-library'

export const runtime = 'nodejs'
export const maxDuration = 60

interface Message {
    role: 'user' | 'assistant' | 'system'
    content: string
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { messages, useMCP, model: requestedModel } = body

        if (!messages || !Array.isArray(messages)) {
            return NextResponse.json(
                { error: 'Messages array is required' },
                { status: 400 }
            )
        }

        const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434'
        // Use the requested model if provided and not empty, otherwise fall back to env var or default
        const model = (requestedModel && requestedModel.trim() !== '')
            ? requestedModel
            : (process.env.OLLAMA_MODEL || 'llama3.2')

        console.log('Chat request - requestedModel:', requestedModel, 'using model:', model)

        // Get the last user message
        const lastMessage = messages[messages.length - 1]
        const userMessage = lastMessage?.content || ''

        // If MCP is enabled, detect database intent and execute tools
        let toolResult: string | null = null
        let toolExecuted = false

        if (useMCP && lastMessage?.role === 'user') {
            console.log('[MCP] Checking intent for message:', userMessage)
            const intent = detectDatabaseIntent(userMessage)

            if (intent) {
                console.log('[MCP] Detected database intent:', JSON.stringify(intent, null, 2))
                try {
                    let mcpResult: any

                    switch (intent.type) {
                        case 'query':
                            console.log('[MCP] Executing SQL query:', intent.query)
                            mcpResult = await callMCPTool('kdbx_run_sql_query', { query: intent.query })
                            console.log('[MCP] Query result received:', typeof mcpResult)
                            const queryContent = extractStructuredContent(mcpResult)
                            toolResult = `Query result: ${JSON.stringify(queryContent, null, 2)}`
                            toolExecuted = true
                            break

                        case 'similarity_search':
                            console.log('[MCP] Executing similarity search:', { table: intent.table_name, query: intent.query, n: intent.n })
                            mcpResult = await callMCPTool('kdbx_similarity_search', {
                                table_name: intent.table_name,
                                query: intent.query,
                                n: intent.n,
                            })
                            console.log('[MCP] Similarity search result received')
                            const similarityContent = extractStructuredContent(mcpResult)
                            toolResult = `Similarity search results: ${JSON.stringify(similarityContent, null, 2)}`
                            toolExecuted = true
                            break

                        case 'hybrid_search':
                            console.log('[MCP] Executing hybrid search:', { table: intent.table_name, query: intent.query, n: intent.n })
                            mcpResult = await callMCPTool('kdbx_hybrid_search', {
                                table_name: intent.table_name,
                                query: intent.query,
                                n: intent.n,
                            })
                            console.log('[MCP] Hybrid search result received')
                            const hybridContent = extractStructuredContent(mcpResult)
                            toolResult = `Hybrid search results: ${JSON.stringify(hybridContent, null, 2)}`
                            toolExecuted = true
                            break
                    }
                    console.log('[MCP] Tool execution completed successfully')
                } catch (error) {
                    console.error('[MCP] Error executing database tool:', error)
                    const errorMessage = error instanceof Error ? error.message : String(error)
                    const errorStack = error instanceof Error ? error.stack : undefined
                    console.error('[MCP] Error stack:', errorStack)
                    console.error('[MCP] Error details:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2))
                    
                    // Provide more detailed error information
                    toolResult = `Error executing database operation: ${errorMessage}${errorStack ? `\n\nStack: ${errorStack}` : ''}`
                    toolExecuted = true
                }
            } else {
                console.log('[MCP] No database intent detected for message:', userMessage)
            }
        } else {
            if (!useMCP) {
                console.log('[MCP] MCP is disabled')
            }
            if (lastMessage?.role !== 'user') {
                console.log('[MCP] Last message is not from user:', lastMessage?.role)
            }
        }

        // Format messages for Ollama
        const formattedMessages = messages.slice(0, -1).map((msg: Message) => ({
            role: msg.role === 'assistant' ? 'assistant' : 'user',
            content: msg.content,
        }))

        // If a tool was executed, modify the last user message to include the tool result
        if (toolExecuted && toolResult) {
            // Replace the last user message with one that includes the tool result
            formattedMessages.push({
                role: 'user',
                content: `${userMessage}\n\n[Database operation result: ${toolResult}]`,
            })
        } else {
            // Add the last message as-is if no tool was executed
            formattedMessages.push({
                role: 'user',
                content: userMessage,
            })
        }

        // Prepare the request body for Ollama
        const ollamaBody = {
            model,
            messages: formattedMessages,
            stream: false,
        }

        // If MCP is enabled, add system instructions
        if (useMCP) {
            const systemMessage = {
                role: 'system' as const,
                content: `You are a helpful assistant with access to KDB-X database. 
When users ask to query data, perform similarity searches, or hybrid searches, the database operations have already been executed automatically.
You should acknowledge the operation and provide a friendly response about what was done.
If a database operation was executed, explain the result in a user-friendly way.
For SQL queries, explain the results clearly. For similarity and hybrid searches, explain the matching results.
KDB-X supports SQL SELECT queries, vector similarity search, and hybrid search (combining vector and sparse text search).`,
            }

            // Add system message if not already present
            if (!formattedMessages.some((msg: any) => msg.role === 'system')) {
                ollamaBody.messages = [systemMessage, ...formattedMessages]
            }
        }

        // Call Ollama API
        let response: Response
        try {
            response = await fetch(`${ollamaUrl}/api/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(ollamaBody),
                signal: AbortSignal.timeout(60000), // 60 second timeout
            })
        } catch (fetchError) {
            console.error('Failed to connect to Ollama:', fetchError)
            if (fetchError instanceof Error && fetchError.name === 'TimeoutError') {
                return NextResponse.json(
                    {
                        error: 'Connection to Ollama timed out. Make sure Ollama is running.',
                        details: 'Try running: ollama serve',
                        suggestion: 'Check if Ollama is running at ' + ollamaUrl
                    },
                    { status: 504 }
                )
            }
            return NextResponse.json(
                {
                    error: 'Failed to connect to Ollama',
                    details: fetchError instanceof Error ? fetchError.message : String(fetchError),
                    suggestion: `Make sure Ollama is running at ${ollamaUrl}. Try: ollama serve`
                },
                { status: 503 }
            )
        }

        if (!response.ok) {
            const errorText = await response.text()
            console.error('Ollama API error:', response.status, errorText)

            let errorMessage = `Ollama API error: ${response.statusText}`
            let suggestion = ''

            if (response.status === 404) {
                errorMessage = `Model "${model}" not found`
                suggestion = `The model "${model}" is not available. Try: ollama pull ${model} or check available models with: ollama list`
            } else if (response.status === 500) {
                errorMessage = 'Ollama server error'
                suggestion = 'Check Ollama logs for more details. Make sure the model is properly installed.'
            }

            return NextResponse.json(
                {
                    error: errorMessage,
                    details: errorText,
                    suggestion,
                    model,
                    ollamaUrl
                },
                { status: response.status }
            )
        }

        const data = await response.json()

        return NextResponse.json({
            message: data.message?.content || data.response || 'No response from model',
            model: data.model || model,
        })
    } catch (error) {
        console.error('Chat API error:', error)
        return NextResponse.json(
            { error: 'Failed to process chat request', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        )
    }
}

