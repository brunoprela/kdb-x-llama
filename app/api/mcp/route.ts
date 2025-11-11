import { NextRequest, NextResponse } from 'next/server'
import { callMCPTool, extractStructuredContent, getAvailableTools, getToolsInfo } from '@/lib/kdbx-mcp-library'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(request: NextRequest) {
  try {
    const { tool, arguments: args } = await request.json()

    if (!tool) {
      return NextResponse.json(
        { error: 'Tool name is required' },
        { status: 400 }
      )
    }

    // Call the MCP tool directly
    const mcpResult = await callMCPTool(tool, args || {})
    
    // Extract structured content from the MCP tool response
    const result = extractStructuredContent(mcpResult)

    return NextResponse.json({
      tool,
      result,
      isError: false, // MCP client throws on error, so if we get here it succeeded
    })
  } catch (error) {
    console.error('MCP API error:', error)
    return NextResponse.json(
      {
        error: 'Failed to execute MCP tool',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}

// GET endpoint to list available tools
export async function GET() {
  try {
    const tools = await getToolsInfo()
    
    return NextResponse.json({
      tools: tools.map(tool => ({
        name: tool.name,
        title: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: 'Failed to list tools',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}

