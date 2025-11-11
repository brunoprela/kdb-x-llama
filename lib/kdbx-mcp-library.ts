import { KdbxMcpServer, loadAppSettings, setupLogging } from 'kdb-x-mcp-server-ts'

let mcpServerInstance: KdbxMcpServer | null = null
let initializationPromise: Promise<KdbxMcpServer> | null = null
let isInitializing = false
let handlersRegistered = false

/**
 * Get or create the KDB-X MCP server instance
 * This uses the server as a library, not as a separate process
 */
export async function getKdbxMCPServer(): Promise<KdbxMcpServer> {
    if (mcpServerInstance) {
        return mcpServerInstance
    }

    // If initialization is in progress, wait for it
    if (initializationPromise) {
        return initializationPromise
    }

    // Prevent multiple simultaneous initializations
    if (isInitializing) {
        if (initializationPromise) {
            return initializationPromise
        }
    }

    isInitializing = true

    // Start initialization
    initializationPromise = (async () => {
        try {
            console.log('[MCP] Starting KDB-X MCP server initialization...')

            // Load configuration from environment variables
            const config = loadAppSettings()
            console.log('[MCP] Configuration loaded:', {
                host: config.db.host,
                port: config.db.port,
                logLevel: config.mcp.logLevel,
            })

            // Setup logging
            const logger = setupLogging(config.mcp.logLevel)
            console.log('[MCP] Logger initialized')

            // Create server instance
            // The server is used as a library, so we don't start the transport
            console.log('[MCP] Creating KdbxMcpServer instance...')
            mcpServerInstance = new KdbxMcpServer(config, logger)
            console.log('[MCP] KdbxMcpServer instance created')

            // The server needs to register handlers (tools, resources, prompts)
            // registerHandlers() is a private method that sets up tools, resources, and prompts
            // We need to call it manually to register the tools without starting the transport

            // Verify we can access the internal MCP server first
            console.log('[MCP] Verifying internal MCP server access...')
            const internalMcpServer = (mcpServerInstance as any).mcpServer
            if (!internalMcpServer) {
                console.error('[MCP] Internal MCP server not found. Available properties:', Object.keys(mcpServerInstance))
                throw new Error('Could not access internal MCP server instance')
            }
            console.log('[MCP] ✓ Internal MCP server accessed')

            // Check if handlers are already registered by checking for registered tools
            const existingTools = (internalMcpServer as any)._registeredTools || {}
            const hasRegisteredTools = Object.keys(existingTools).length > 0

            if (hasRegisteredTools && handlersRegistered) {
                console.log('[MCP] Handlers already registered, skipping registration')
                console.log(`[MCP] Existing tools: ${Object.keys(existingTools).join(', ')}`)
            } else {
                // Access the private registerHandlers method using type assertion
                // This is necessary because the method is private but we need it for library usage
                console.log('[MCP] Checking for registerHandlers method...')
                const registerHandlersMethod = (mcpServerInstance as any).registerHandlers
                if (typeof registerHandlersMethod === 'function') {
                    // Call registerHandlers to set up tools, resources, and prompts
                    // This registers: kdbx_run_sql_query, kdbx_similarity_search, kdbx_hybrid_search
                    console.log('[MCP] Calling registerHandlers...')
                    try {
                        registerHandlersMethod.call(mcpServerInstance)
                        handlersRegistered = true
                        console.log('[MCP] ✓ Registered MCP handlers (tools, resources, prompts)')
                    } catch (registerError) {
                        // If registration fails due to already registered, that's okay
                        if (registerError instanceof Error && registerError.message.includes('already registered')) {
                            console.log('[MCP] Handlers were already registered (this is okay)')
                            handlersRegistered = true
                        } else {
                            console.error('[MCP] Error registering handlers:', registerError)
                            throw registerError
                        }
                    }
                } else {
                    console.error('[MCP] registerHandlers method not found. Available methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(mcpServerInstance)))
                    throw new Error('registerHandlers method not found. The server structure may have changed.')
                }
            }

            console.log('[MCP] ✓ KDB-X MCP server initialized as library')

            // List available tools for verification
            const tools = await getAvailableTools()
            console.log(`[MCP] ✓ Available tools: ${tools.join(', ')}`)

            return mcpServerInstance
        } catch (error) {
            console.error('[MCP] ✗ Error initializing KDB-X MCP server:', error)
            if (error instanceof Error) {
                console.error('[MCP] Error message:', error.message)
                console.error('[MCP] Error stack:', error.stack)
            }
            mcpServerInstance = null
            handlersRegistered = false
            throw error
        } finally {
            initializationPromise = null
            isInitializing = false
        }
    })()

    return initializationPromise
}

/**
 * Get the internal MCP server instance to access registered tools
 */
async function getInternalMCPServer(): Promise<any> {
    const server = await getKdbxMCPServer()

    // Access the private mcpServer property
    // The KdbxMcpServer class has a private mcpServer property that contains the actual MCP server
    const internalServer = (server as any).mcpServer

    if (!internalServer) {
        throw new Error('Could not access internal MCP server instance. The server may need to be initialized.')
    }

    return internalServer
}

/**
 * Call an MCP tool directly by accessing the registered tool handlers
 */
export async function callMCPTool(toolName: string, args: Record<string, any>): Promise<any> {
    try {
        console.log(`[MCP] Calling tool: ${toolName} with args:`, JSON.stringify(args, null, 2))

        const internalServer = await getInternalMCPServer()
        console.log(`[MCP] Internal server retrieved, checking for tool: ${toolName}`)

        // Access the registered tools from the MCP server
        // The MCP SDK stores tools in _registeredTools
        const registeredTools = (internalServer as any)._registeredTools || {}
        console.log(`[MCP] Registered tools:`, Object.keys(registeredTools))

        if (!registeredTools[toolName]) {
            const availableTools = Object.keys(registeredTools)
            const errorMsg = `Tool ${toolName} is not registered. Available tools: ${availableTools.join(', ') || 'none'}`
            console.error(`[MCP] ${errorMsg}`)
            throw new Error(errorMsg)
        }

        // Get the tool registration
        const toolRegistration = registeredTools[toolName]
        console.log(`[MCP] Tool registration found, keys:`, Object.keys(toolRegistration || {}))

        // The handler might be stored as 'callback', 'handler', or directly callable
        const toolHandler = toolRegistration?.callback ||
            toolRegistration?.handler ||
            (typeof toolRegistration === 'function' ? toolRegistration : null)

        if (!toolHandler || typeof toolHandler !== 'function') {
            const errorMsg = `Tool ${toolName} handler is not a function. Registration keys: ${Object.keys(toolRegistration || {}).join(', ')}`
            console.error(`[MCP] ${errorMsg}`)
            throw new Error(errorMsg)
        }

        console.log(`[MCP] Calling tool handler for ${toolName}...`)
        // Call the tool handler with the arguments
        // MCP tool handlers typically expect the arguments as an object
        const result = await toolHandler(args)
        console.log(`[MCP] Tool ${toolName} returned result type:`, typeof result)

        return result
    } catch (error) {
        console.error(`[MCP] Error calling MCP tool ${toolName}:`, error)
        if (error instanceof Error) {
            console.error(`[MCP] Error message:`, error.message)
            console.error(`[MCP] Error stack:`, error.stack)
        }
        throw error
    }
}

/**
 * Get all available MCP tool names
 */
export async function getAvailableTools(): Promise<string[]> {
    try {
        const internalServer = await getInternalMCPServer()
        const registeredTools = (internalServer as any)._registeredTools || {}
        return Object.keys(registeredTools)
    } catch (error) {
        console.error('Error getting available tools:', error)
        return []
    }
}

/**
 * Get detailed information about available tools
 */
export async function getToolsInfo(): Promise<Array<{ name: string; description: string; inputSchema: any }>> {
    try {
        const internalServer = await getInternalMCPServer()
        const registeredTools = (internalServer as any)._registeredTools || {}

        return Object.entries(registeredTools).map(([name, registration]: [string, any]) => {
            // Try to extract description and schema from the registration
            const description = registration?.description ||
                registration?.config?.description ||
                ''
            const inputSchema = registration?.inputSchema ||
                registration?.config?.inputSchema ||
                registration?.schema ||
                {}

            return {
                name,
                description,
                inputSchema,
            }
        })
    } catch (error) {
        console.error('Error getting tools info:', error)
        return []
    }
}

/**
 * Helper to extract structured content from MCP tool response
 */
export function extractStructuredContent(result: any): any {
    // If result has content array (MCP format)
    if (result && typeof result === 'object' && Array.isArray(result.content)) {
        const textContent = result.content.find((c: any) => c.type === 'text')
        if (textContent && textContent.text) {
            try {
                return JSON.parse(textContent.text)
            } catch {
                return textContent.text
            }
        }
        return result.content
    }

    // If result has structuredContent
    if (result && result.structuredContent) {
        return result.structuredContent
    }

    // If result is already a plain object or primitive, return it
    if (result !== null && typeof result === 'object') {
        return result
    }

    return result
}

