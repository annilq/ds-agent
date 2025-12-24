import Anthropic from '@anthropic-ai/sdk'
import fs from 'node:fs'
import path from 'node:path'

export type GetUserMessage = () => Promise<string | null>

export class Agent {
  private client: Anthropic
  private getUserMessage: GetUserMessage
  private conversation: Array<{
    role: 'user' | 'assistant'
    content: Array<any>
  }>

  constructor(client: Anthropic, getUserMessage: GetUserMessage) {
    this.client = client
    this.getUserMessage = getUserMessage
    this.conversation = []
  }

  async run(): Promise<void> {
    // Intro
    process.stdout.write('Chat with Claude (press Ctrl+C to quit)\n')

    while (true) {
      process.stdout.write('\x1b[94mYou\x1b[0m: ')
      const input = await this.getUserMessage()
      if (input == null) break

      const userMessage = {
        role: 'user' as const,
        content: [{ type: 'text', text: input }],
      }
      this.conversation.push(userMessage)

      const message = await this.runInference(this.conversation)
      this.conversation.push({
        role: 'assistant',
        content: message.content,
      })

      for (const block of message.content) {
        if (block.type === 'text') {
          process.stdout.write(`\x1b[93mClaude\x1b[0m: ${block.text}\n`)
        }
      }
    }
  }

  private async runInference(conversation: Array<{ role: 'user' | 'assistant'; content: any[] }>) {
    const message = await this.client.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 1024,
      messages: conversation,
      tools: [
        {
          name: 'read_file',
          description: '读取并返回指定文件的内容',
          input_schema: {
            type: 'object',
            properties: { path: { type: 'string' } },
            required: ['path'],
            additionalProperties: false,
          },
        },
      ],
    })

    const toolCalls = (message as any).content.filter((b: any) => b.type === 'tool_use')
    if (toolCalls.length === 0) {
      return message
    }

    const results: any[] = []
    for (const call of toolCalls) {
      if ((call as any).name === 'read_file') {
        const filePath = (call as any).input?.path as string
        results.push({
          type: 'tool_result',
          tool_use_id: (call as any).id,
          content: this.readFile(filePath),
        })
      } else {
        results.push({
          type: 'tool_result',
          tool_use_id: (call as any).id,
          content: `Error: unknown tool ${(call as any).name}`,
          is_error: true,
        })
      }
    }

    const followUp = await this.client.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 1024,
      messages: [
        ...conversation,
        { role: 'assistant' as const, content: (message as any).content },
        { role: 'user' as const, content: results },
      ],
    })
    return followUp
  }

  private readFile(filePath: string): string {
    try {
      const abs = path.isAbsolute(filePath)
        ? filePath
        : path.join(process.cwd(), filePath)
      const stat = fs.statSync(abs)
      if (!stat.isFile()) {
        return `Error: not a file: ${abs}`
      }
      const content = fs.readFileSync(abs, 'utf8')
      // Limit to avoid flooding
      return content.length > 100_000
        ? content.slice(0, 100_000) + '\n... [truncated]'
        : content
    } catch (err: any) {
      return `Error: ${err?.message ?? String(err)}`
    }
  }
}
