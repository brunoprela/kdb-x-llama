/**
 * Intent detection and parsing for KDB-X database operations
 */

export interface QueryIntent {
  type: 'query'
  query: string
}

export interface SimilaritySearchIntent {
  type: 'similarity_search'
  table_name: string
  query: string
  n?: number
}

export interface HybridSearchIntent {
  type: 'hybrid_search'
  table_name: string
  query: string
  n?: number
}

export type DatabaseIntent = QueryIntent | SimilaritySearchIntent | HybridSearchIntent

/**
 * Detects database operation intent from user message
 */
export function detectDatabaseIntent(message: string): DatabaseIntent | null {
  const lowerMessage = message.toLowerCase().trim()

  // Similarity search intent detection
  // Look for keywords like "similar", "semantic", "vector", "find similar", "search similar"
  if (lowerMessage.includes('similar') || lowerMessage.includes('semantic') || 
      lowerMessage.includes('vector search') || lowerMessage.includes('find similar')) {
    
    // Try to extract table name
    const tableMatch = message.match(/(?:table|in|from)\s+(\w+)/i)
    const tableName = tableMatch ? tableMatch[1] : extractTableName(message)
    
    // Extract the search query (everything after "search for", "find", "similar to", etc.)
    let searchQuery = message
    const searchPatterns = [
      /(?:search|find|similar to|semantic search|vector search).*?(?:for|:)\s*(.+)/i,
      /(?:find|search).*?similar.*?(?:to|for|:)\s*(.+)/i,
    ]
    
    for (const pattern of searchPatterns) {
      const match = message.match(pattern)
      if (match && match[1]) {
        searchQuery = match[1].trim()
        break
      }
    }
    
    // Extract number of results
    const nMatch = message.match(/(?:top|first|limit|return|get)\s+(\d+)/i)
    const n = nMatch ? parseInt(nMatch[1], 10) : undefined
    
    if (tableName && searchQuery) {
      // Check if it's hybrid search (keywords like "hybrid", "combined", "both")
      if (lowerMessage.includes('hybrid') || lowerMessage.includes('combined') || 
          lowerMessage.includes('both vector and text')) {
        return {
          type: 'hybrid_search',
          table_name: tableName,
          query: searchQuery,
          n,
        }
      }
      
      return {
        type: 'similarity_search',
        table_name: tableName,
        query: searchQuery,
        n,
      }
    }
  }

  // Hybrid search intent detection
  if (lowerMessage.includes('hybrid search') || lowerMessage.includes('combined search')) {
    const tableMatch = message.match(/(?:table|in|from)\s+(\w+)/i)
    const tableName = tableMatch ? tableMatch[1] : extractTableName(message)
    
    const searchPattern = /(?:search|find|for|:)\s*(.+)/i
    const searchMatch = message.match(searchPattern)
    const searchQuery = searchMatch ? searchMatch[1].trim() : message
    
    const nMatch = message.match(/(?:top|first|limit|return|get)\s+(\d+)/i)
    const n = nMatch ? parseInt(nMatch[1], 10) : undefined
    
    if (tableName && searchQuery) {
      return {
        type: 'hybrid_search',
        table_name: tableName,
        query: searchQuery,
        n,
      }
    }
  }

  // SQL query intent detection
  if (lowerMessage.includes('show') || lowerMessage.includes('display') || 
      lowerMessage.includes('list') || lowerMessage.includes('get') ||
      lowerMessage.includes('fetch') || lowerMessage.includes('query') ||
      lowerMessage.includes('select') || lowerMessage.includes('find')) {
    
    // Try to extract SQL query
    const sqlMatch = message.match(/SELECT\s+.+?FROM\s+\w+/i)
    if (sqlMatch) {
      return {
        type: 'query',
        query: sqlMatch[0],
      }
    }

    // Try to construct a simple query from natural language
    const tableName = extractTableName(message)
    if (tableName) {
      let query = `SELECT * FROM ${tableName}`
      
      // Extract filters
      const whereConditions: string[] = []
      
      // Look for WHERE conditions
      if (lowerMessage.includes('where')) {
        const whereMatch = message.match(/where\s+(.+)/i)
        if (whereMatch) {
          whereConditions.push(whereMatch[1])
        }
      }
      
      // Look for common filter patterns
      if (lowerMessage.includes('limit') || lowerMessage.includes('first') || lowerMessage.includes('top')) {
        const limitMatch = message.match(/(?:limit|first|top)\s+(\d+)/i)
        if (limitMatch) {
          query += ` LIMIT ${limitMatch[1]}`
        } else {
          query += ' LIMIT 10'
        }
      } else {
        query += ' LIMIT 10'
      }
      
      return {
        type: 'query',
        query,
      }
    }
  }

  return null
}

/**
 * Extract table name from message
 */
function extractTableName(message: string): string | null {
  // Common words that should not be considered table names
  const commonWords = ['select', 'from', 'where', 'table', 'the', 'a', 'an', 'and', 'or', 'not', 
    'show', 'display', 'list', 'get', 'fetch', 'query', 'find', 'me', 'all', 'records', 
    'data', 'rows', 'columns', 'in', 'is', 'are', 'was', 'were', 'be', 'been', 'being']
  
  // Priority 1: "table <name>" - most specific pattern
  const tablePattern = /\btable\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi
  const tableMatches = Array.from(message.matchAll(tablePattern))
  for (const match of tableMatches) {
    if (match && match[1]) {
      const potentialTable = match[1].toLowerCase()
      if (!commonWords.includes(potentialTable)) {
        return match[1] // Return original case
      }
    }
  }
  
  // Priority 2: "from <name>" - but only if "table" keyword wasn't found
  const fromPattern = /\bfrom\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi
  const fromMatches = Array.from(message.matchAll(fromPattern))
  for (const match of fromMatches) {
    if (match && match[1]) {
      const potentialTable = match[1].toLowerCase()
      // Skip if it's "table" keyword itself
      if (potentialTable !== 'table' && !commonWords.includes(potentialTable)) {
        return match[1] // Return original case
      }
    }
  }
  
  // Priority 3: "<name> table"
  const nameTablePattern = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s+table\b/gi
  const nameTableMatches = Array.from(message.matchAll(nameTablePattern))
  for (const match of nameTableMatches) {
    if (match && match[1]) {
      const potentialTable = match[1].toLowerCase()
      if (!commonWords.includes(potentialTable)) {
        return match[1] // Return original case
      }
    }
  }
  
  // Priority 4: "in <name>"
  const inPattern = /\bin\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi
  const inMatches = Array.from(message.matchAll(inPattern))
  for (const match of inMatches) {
    if (match && match[1]) {
      const potentialTable = match[1].toLowerCase()
      if (!commonWords.includes(potentialTable)) {
        return match[1] // Return original case
      }
    }
  }
  
  return null
}

