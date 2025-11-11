import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'KDB-X Chat with Ollama',
  description: 'Chat interface with Ollama local models and KDB-X MCP integration',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

