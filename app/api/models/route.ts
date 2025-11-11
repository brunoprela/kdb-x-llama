import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const maxDuration = 10

export async function GET() {
  try {
    const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434'

    // Fetch available models from Ollama
    const response = await fetch(`${ollamaUrl}/api/tags`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('Ollama API error:', errorText)
      return NextResponse.json(
        { error: `Failed to fetch models: ${response.statusText}`, details: errorText },
        { status: response.status }
      )
    }

    const data = await response.json()

    // Extract model names from the response
    const models = data.models?.map((model: any) => ({
      name: model.name,
      modified_at: model.modified_at,
      size: model.size,
    })) || []

    // Use the first available model as default if the env var model doesn't exist
    const envModel = process.env.OLLAMA_MODEL || 'llama3.2'
    const defaultModel = models.find((m: any) => m.name === envModel) 
      ? envModel 
      : (models.length > 0 ? models[0].name : 'llama3.2')

    return NextResponse.json({
      models,
      defaultModel,
    })
  } catch (error) {
    console.error('Models API error:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch models',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}

