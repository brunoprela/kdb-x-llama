/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  
  // Exclude .node files from output file tracing
  experimental: {
    outputFileTracingExcludes: {
      '*': [
        'node_modules/onnxruntime-node/**/*',
        '**/*.node',
      ],
    },
  },
  
  webpack: (config, { isServer, webpack }) => {
    if (isServer) {
      // For server-side: externalize onnxruntime-node to prevent webpack from bundling it
      // This allows the native module to be loaded at runtime from node_modules
      const originalExternals = config.externals
      
      const makeExternal = ({ request }, callback) => {
        // Check if this is onnxruntime-node or a .node file
        if (request) {
          // Externalize the entire onnxruntime-node package
          if (request === 'onnxruntime-node' || request.startsWith('onnxruntime-node/')) {
            return callback(null, `commonjs ${request}`)
          }
          
          // Externalize any direct .node file imports
          if (request.endsWith('.node')) {
            return callback(null, `commonjs ${request}`)
          }
          
          // Externalize any paths containing onnxruntime-node binaries
          if (request.includes('onnxruntime-node') || request.includes('onnxruntime_binding.node')) {
            return callback(null, `commonjs ${request}`)
          }
        }
        callback()
      }
      
      // Wrap existing externals - this must happen BEFORE webpack tries to parse
      if (Array.isArray(originalExternals)) {
        config.externals = [makeExternal, ...originalExternals]
      } else if (typeof originalExternals === 'function') {
        config.externals = [makeExternal, originalExternals]
      } else if (originalExternals) {
        config.externals = [makeExternal, originalExternals]
      } else {
        config.externals = makeExternal
      }
      
      // Prevent webpack from trying to parse .node files as JavaScript
      // This tells webpack to skip parsing but still allow the module to be required
      if (Array.isArray(config.module.noParse)) {
        config.module.noParse.push(/\.node$/)
      } else if (config.module.noParse) {
        config.module.noParse = [config.module.noParse, /\.node$/]
      } else {
        config.module.noParse = /\.node$/
      }
    } else {
      // For client-side: .node files should never be imported
      // Ignore all Node.js built-ins and native modules
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        url: false,
        zlib: false,
        http: false,
        https: false,
        assert: false,
        os: false,
        path: false,
      }
      
      // Completely ignore .node files on client-side
      config.plugins.push(
        new webpack.IgnorePlugin({
          checkResource(resource) {
            return resource.endsWith('.node')
          },
        })
      )
    }
    
    return config
  },
}

module.exports = nextConfig

