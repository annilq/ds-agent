import Anthropic from '@anthropic-ai/sdk'
import { getToolSpecs, executeToolUses } from './tools'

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
      model: 'deepseek-chat',
      max_tokens: 1024,
      messages: conversation,
      tools: getToolSpecs(),
      tool_choice: { type: 'auto' },
    })

    const toolCalls = (message as any).content.filter((b: any) => b.type === 'tool_use')
    if (toolCalls.length === 0) {
      return message
    }

    const results = executeToolUses(toolCalls)

    const followUp = await this.client.messages.create({
      model: 'deepseek-chat',
      max_tokens: 1024,
      messages: [
        ...conversation,
        { role: 'assistant' as const, content: (message as any).content },
        { role: 'user' as const, content: results },
      ],
      tool_choice: { type: 'auto' },
    })
    return followUp
  }

}
