import Anthropic from '@anthropic-ai/sdk'
import { Agent } from './agent'
import readline from 'node:readline'

async function main() {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  })

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  })

  const getUserMessage = async (): Promise<string | null> => {
    return new Promise((resolve) => {
      rl.once('line', (line) => {
        resolve(line.trim())
      })
      rl.once('close', () => {
        resolve(null)
      })
    })
  }

  const agent = new Agent(client, getUserMessage)
  try {
    await agent.run()
  } catch (err: any) {
    process.stderr.write(`Error: ${err?.message ?? String(err)}\n`)
  } finally {
    rl.close()
  }
}

main().catch((err) => {
  process.stderr.write(`Fatal: ${err?.message ?? String(err)}\n`)
  process.exit(1)
})
