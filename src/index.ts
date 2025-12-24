import Anthropic from '@anthropic-ai/sdk'
import { Agent } from './agent'
import readline from 'node:readline'

async function main() {
  const baseURL = process.env.ANTHROPIC_BASE_URL
  const apiKey = process.env.ANTHROPIC_API_KEY

  if (!apiKey) {
    process.stderr.write('1) Anthropic：export ANTHROPIC_API_KEY=sk-ant-xxxx\n')
    process.stderr.write('2) DeepSeek  ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic && export ANTHROPIC_AUTH_TOKEN=你的DEEPSEEK_API_KEY\n')
    process.exit(1)
  }

  const client = new Anthropic({
    ...(baseURL ? { baseURL } : {}),
    ...(apiKey ? { apiKey } : {}),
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
