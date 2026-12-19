import type { McpScope, McpToolName } from '@acore-wowdb/shared';
import type { z } from 'zod';

export interface McpToolContext {
  readonly tokenId: number;
  readonly tokenName: string;
  readonly scope: McpScope;
  readonly clientIp: string;
}

export interface McpToolResult {
  readonly output: unknown;
  readonly resultCount: number | null;
}

export interface McpToolDefinition<S extends z.ZodType = z.ZodType> {
  readonly name: McpToolName;
  readonly title: string;
  readonly description: string;
  readonly scope: McpScope;
  readonly inputSchema: S;
  readonly preCheck?: (input: z.infer<S>) => void;
  readonly execute: (input: z.infer<S>, context: McpToolContext) => Promise<McpToolResult>;
}

export interface AnyMcpToolDefinition {
  readonly name: McpToolName;
  readonly title: string;
  readonly description: string;
  readonly scope: McpScope;
  readonly inputSchema: z.ZodType;
  readonly preCheck?: (input: unknown) => void;
  readonly execute: (input: unknown, context: McpToolContext) => Promise<McpToolResult>;
}
