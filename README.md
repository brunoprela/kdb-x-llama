# KDB-X Chat with Ollama

A Next.js chat application that integrates Ollama local models with KDB-X MCP server for database interactions.

## Features

- 💬 Chat interface with Ollama local models
- 🔄 Model selection from locally available Ollama models
- 🗄️ KDB-X MCP integration for database queries
- 🔍 Vector similarity search and hybrid search capabilities
- 🎨 Modern, responsive UI with dark mode support
- 🔧 Tool-based database operations (SQL queries, similarity search, hybrid search)

## Prerequisites

- Node.js v20.0.0 or newer
- KDB-X/KDB+ service running and accessible
- Ollama installed and running locally

## Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd kdb-x-llama
```

### 2. Install Ollama

Follow the instructions at [Ollama.ai](https://ollama.ai) to install Ollama on your system.

Then pull a model (e.g., llama3.2):

```bash
ollama pull llama3.2
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env.local` file (copy from `.env.example`):

```bash
cp .env.example .env.local
```

Edit `.env.local` with your configuration:

```env
# Ollama Configuration
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2

# KDB-X MCP Configuration
# The MCP server runs as a library within the Next.js application
KDBX_MCP_LOG_LEVEL=INFO

# KDB-X Database Configuration
KDBX_DB_HOST=127.0.0.1
KDBX_DB_PORT=5000
KDBX_DB_USERNAME=
KDBX_DB_PASSWORD=
KDBX_DB_TLS=false
KDBX_DB_TIMEOUT=1
KDBX_DB_RETRY=2

# KDB-X Embedding Configuration (for similarity search)
KDBX_DB_EMBEDDING_CSV_PATH=src/mcp_server/utils/embeddings.csv
KDBX_DB_METRIC=CS
KDBX_DB_K=5

# Next.js
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Architecture

This application uses the **KDB-X MCP Server as a library** directly within the Next.js application:

1. **Next.js Application**: The web application provides the chat interface
2. **KDB-X MCP Server Library**: Integrated directly into the Next.js app (no separate process)
3. **Tool Handlers**: MCP tools are registered and called directly within the application
4. **KDB-X Database**: The actual database server

The KDB-X MCP server is used as a library, allowing direct access to tool handlers without needing a separate process or transport layer. This provides better integration and performance within the Next.js application.

## KDB-X Setup

### Prerequisites

1. **KDB-X/KDB+ Service**: You need a running KDB-X or KDB+ instance accessible to the MCP server.

2. **SQL Interface**: The KDB-X instance must have the SQL interface loaded. Run `.s.init[]` in your KDB-X session.

3. **AI Libraries (Optional)**: For similarity search and hybrid search features, load AI libraries in KDB-X:
   ```
   .ai:use\kx.ai`
   ```

4. **kdb-x-mcp-server-ts**: The MCP server is installed as a dependency and used as a library within the application. No separate installation or process management is needed.

### Configuration

Configure the KDB-X connection settings in your `.env.local` file:

- `KDBX_DB_HOST`: KDB-X server hostname or IP address (default: `127.0.0.1`)
- `KDBX_DB_PORT`: KDB-X server port number (default: `5000`)
- `KDBX_DB_USERNAME`: Username for KDB-X authentication (optional)
- `KDBX_DB_PASSWORD`: Password for KDB-X authentication (optional)
- `KDBX_DB_TLS`: Enable TLS for KDB-X connections (default: `false`)
- `KDBX_DB_TIMEOUT`: Timeout in seconds for connection attempts (default: `1`)
- `KDBX_DB_RETRY`: Number of connection retry attempts (default: `2`)

### Embedding Configuration

For similarity search and hybrid search features, configure embeddings:

1. **Create embeddings CSV file**: The file should have the following columns:
   - `table`: Table name
   - `embedding_column`: Column name containing dense embeddings
   - `embedding_provider`: Provider name (e.g., `openai`, `sentence_transformers`)
   - `embedding_model`: Model name
   - `sparse_embedding_column`: Column name for sparse embeddings (optional)
   - `sparse_index_name`: Sparse index name (optional)
   - `sparse_tokenizer_provider`: Sparse tokenizer provider (optional)
   - `sparse_tokenizer_model`: Sparse tokenizer model (optional)

2. **Set path in environment**: Update `KDBX_DB_EMBEDDING_CSV_PATH` in `.env.local`

3. **Configure embedding providers**:
   - **OpenAI**: Requires `OPENAI_API_KEY` environment variable
   - **SentenceTransformers**: Uses `@xenova/transformers` for local model execution

## Usage

### Development

1. **Start KDB-X** (if not already running):
   Ensure your KDB-X service is running and accessible at the configured host and port.

2. **Start the Next.js development server**:
   ```bash
   npm run dev
   ```

3. **Open the application**:
   Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production

Build the application:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

## How to Use

1. **Select a Model**: Use the dropdown in the header to select from your locally available Ollama models
2. **Enable KDB-X MCP**: Toggle the "Enable KDB-X MCP" checkbox to allow the assistant to interact with KDB-X
3. **Start Chatting**: Type your message and send. The assistant can:
   - Answer general questions using the selected Ollama model
   - Execute SQL SELECT queries against KDB-X databases
   - Perform vector similarity searches on KDB-X tables
   - Perform hybrid searches (combining vector and sparse text search)

## Supported Operations

### SQL Queries

Execute SELECT queries against KDB-X databases:

- "Show me all records from table trades"
- "SELECT * FROM trades LIMIT 10"
- "Query the prices table for the last 100 records"

### Similarity Search

Perform vector similarity search on tables with embeddings:

- "Find similar records to 'bitcoin price analysis' in the documents table"
- "Search for similar items in table products with query 'laptop computer'"
- "Perform similarity search in table articles for 'machine learning'"

### Hybrid Search

Perform hybrid search combining vector similarity and sparse text search:

- "Hybrid search in table documents for 'financial data analysis'"
- "Find similar items in table products using hybrid search for 'smartphone'"

## API Endpoints

### `/api/chat`

POST request to send chat messages to Ollama.

**Request body:**
```json
{
  "messages": [
    { "role": "user", "content": "Hello!" }
  ],
  "model": "llama3.2",
  "useMCP": true
}
```

**Response:**
```json
{
  "message": "Hello! How can I help you?",
  "model": "llama3.2"
}
```

### `/api/models`

GET request to fetch available Ollama models.

**Response:**
```json
{
  "models": [
    {
      "name": "llama3.2",
      "modified_at": "2024-01-01T00:00:00Z",
      "size": 2000000000
    }
  ],
  "defaultModel": "llama3.2"
}
```

### `/api/mcp`

POST request to execute KDB-X MCP tools.

**Request body:**
```json
{
  "tool": "kdbx_run_sql_query",
  "arguments": {
    "query": "SELECT * FROM trades LIMIT 10"
  }
}
```

**Available tools:**
- `kdbx_run_sql_query`: Execute SQL SELECT queries
- `kdbx_similarity_search`: Perform vector similarity search
- `kdbx_hybrid_search`: Perform hybrid search

## Project Structure

```
kdb-x-llama/
├── app/
│   ├── api/
│   │   ├── chat/          # Ollama chat API with MCP integration
│   │   ├── models/        # Ollama models API
│   │   └── mcp/           # KDB-X MCP API
│   ├── globals.css        # Global styles
│   ├── layout.tsx         # Root layout
│   └── page.tsx           # Main page
├── components/
│   └── Chat.tsx           # Chat component
├── lib/
│   ├── intent-detection.ts    # Intent detection for database operations
│   └── kdbx-mcp-library.ts    # KDB-X MCP server integration (used as library)
├── .env.example           # Environment variables example
└── package.json
```

## How It Works

1. **User sends a message** through the chat interface
2. **Intent detection** analyzes the message to determine if it's a database operation
3. **MCP server library** is initialized (singleton pattern, reused across requests)
4. **Tool execution** calls the appropriate MCP tool handler directly (SQL query, similarity search, etc.)
5. **Results** are formatted and sent to Ollama along with the user's message
6. **Ollama** generates a natural language response explaining the results
7. **Response** is displayed to the user in the chat interface

## Troubleshooting

### Ollama Connection Issues

- Ensure Ollama is running: `ollama serve`
- Check that `OLLAMA_BASE_URL` in `.env.local` is correct
- Verify models are available: `ollama list`

### KDB-X Connection Issues

- Ensure KDB-X service is running and accessible
- Check `KDBX_DB_HOST` and `KDBX_DB_PORT` in `.env.local`
- Verify SQL interface is loaded: run `.s.init[]` in KDB-X session
- Check connection timeout and retry settings
- Verify network connectivity to KDB-X server

### MCP Server Issues

- The MCP server runs as a library within the Next.js application (no separate process needed)
- Check Next.js server logs for MCP server initialization messages
- Verify environment variables are set correctly in `.env.local`
- Ensure the `kdb-x-mcp-server-ts` package is installed: `npm list kdb-x-mcp-server-ts`
- Check that tools are registered correctly (look for "Available tools: ..." in logs)
- Ensure KDB-X connection is working - the server will verify the connection on startup
- If tools are not available, check that `registerHandlers()` is being called successfully

### Embedding/Search Issues

- Verify embeddings CSV file exists and is properly formatted
- Check that embedding columns exist in your tables
- Ensure AI libraries are loaded in KDB-X (for similarity/hybrid search)
- Verify embedding provider configuration (OpenAI API key, etc.)

### Package Installation Issues

- The `kdb-x-mcp-server-ts` package is publicly available on npm
- Try clearing npm cache: `npm cache clean --force`
- Ensure you have Node.js v20.0.0 or newer installed
- Verify the package is installed: `npm list kdb-x-mcp-server-ts`

## License

MIT

## Resources

- [Ollama Documentation](https://ollama.ai/docs)
- [KDB-X Documentation](https://docs.kx.com)
- [KDB-X MCP Server (npm)](https://www.npmjs.com/package/kdb-x-mcp-server-ts)
- [Model Context Protocol](https://modelcontextprotocol.io)

