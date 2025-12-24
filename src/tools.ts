import fs from 'node:fs'
import path from 'node:path'

type ToolUseBlock = {
  type: string
  id?: string
  name?: string
  input?: any
}

export function getToolSpecs(): any[] {
  return [
    {
      name: 'read_file',
      description: 'return the content of the file',
      input_schema: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
        additionalProperties: false,
      },
    },
    {
      name: 'list_files',
      description: 'list files in the directory',
      input_schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          pattern: { type: 'string' },
          recursive: { type: 'boolean' },
        },
        required: ['path'],
        additionalProperties: false,
      },
    },
    {
      name: 'edit_file',
      description: 'edit the content of the file',
      input_schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
          mode: { type: 'string', enum: ['overwrite', 'append'] },
        },
        required: ['path', 'content'],
        additionalProperties: false,
      },
    },
  ]
}

export function executeToolUses(blocks: any[]): any[] {
  const toolCalls = blocks.filter((b: ToolUseBlock) => b.type === 'tool_use')
  const results: any[] = []
  for (const call of toolCalls) {
    console.log('tool_call:', call)
    if (call.name === 'read_file') {
      const filePath = call.input?.path as string
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: readFile(filePath),
      })
    } else if (call.name === 'list_files') {
      const dirPath = call.input?.path as string
      const pattern = call.input?.pattern as string | undefined
      const recursive = !!call.input?.recursive
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: listFiles(dirPath, pattern, recursive),
      })
    } else if (call.name === 'edit_file') {
      const filePath = call.input?.path as string
      const content = call.input?.content as string
      const mode = (call.input?.mode as 'overwrite' | 'append') || 'overwrite'
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: editFile(filePath, content, mode),
      })
    } else {
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: `Error: unknown tool ${call.name}`,
        is_error: true,
      })
    }
  }
  return results
}

function readFile(filePath: string): string {
  try {
    const abs = resolvePath(filePath)
    if (abs.startsWith('Error')) return abs
    const stat = fs.statSync(abs)
    if (!stat.isFile()) {
      return `Error: not a file: ${abs}`
    }
    const content = fs.readFileSync(abs, 'utf8')
    return content.length > 100_000
      ? content.slice(0, 100_000) + '\n... [truncated]'
      : content
  } catch (err: any) {
    return `Error: ${err?.message ?? String(err)}`
  }
}

function listFiles(dirPath: string, pattern?: string, recursive?: boolean): string {
  try {
    const abs = resolvePath(dirPath)
    if (abs.startsWith('Error')) return abs
    const stat = fs.statSync(abs)
    if (!stat.isDirectory()) {
      return `Error: not a directory: ${abs}`
    }
    const regex = pattern ? new RegExp(globToRegExp(pattern)) : null
    const out: string[] = []
    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      for (const e of entries) {
        const p = path.join(dir, e.name)
        if (e.isDirectory()) {
          if (recursive) walk(p)
        } else {
          const rel = path.relative(process.cwd(), p)
          if (!regex || regex.test(e.name)) {
            out.push(rel)
          }
        }
      }
    }
    walk(abs)
    return out.join('\n')
  } catch (err: any) {
    return `Error: ${err?.message ?? String(err)}`
  }
}

function editFile(filePath: string, content: string, mode: 'overwrite' | 'append'): string {
  try {
    const abs = resolvePath(filePath)
    if (abs.startsWith('Error')) return abs
    const dir = path.dirname(abs)
    const dirStat = fs.statSync(dir)
    if (!dirStat.isDirectory()) {
      return `Error: parent not a directory: ${dir}`
    }
    if (mode === 'append') {
      fs.appendFileSync(abs, content, 'utf8')
    } else {
      fs.writeFileSync(abs, content, 'utf8')
    }
    const bytes = Buffer.byteLength(content, 'utf8')
    return `OK ${mode} ${bytes} bytes`
  } catch (err: any) {
    return `Error: ${err?.message ?? String(err)}`
  }
}

function resolvePath(p: string): string {
  const base = process.cwd()
  const abs = path.resolve(base, p)
  const normBase = path.resolve(base)
  if (!abs.startsWith(normBase)) {
    return `Error: path escapes project root: ${abs}`
  }
  return abs
}

function globToRegExp(glob: string): string {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const re = esc.replace(/\*/g, '.*').replace(/\?/g, '.')
  return '^' + re + '$'
}
