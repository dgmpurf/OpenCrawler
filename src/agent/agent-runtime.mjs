import { createSessionStore } from './session-store.mjs';
import { createRuleBasedPlanner } from './planners/rule-based-planner.mjs';
import { buildErrorResponse } from './response-builder.mjs';

let requestCounter = 0;

function createRequestId() {
  requestCounter += 1;
  return `agent-req-${String(requestCounter).padStart(6, '0')}`;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeMaxToolCalls(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return Math.min(parsed, 10);
}

function toolNamesFromRegistry(toolRegistry) {
  if (typeof toolRegistry?.getTools === 'function') {
    return toolRegistry.getTools().map((tool) => tool?.manifest?.name || tool?.name || '').filter(Boolean);
  }
  if (Array.isArray(toolRegistry?.tools)) {
    return toolRegistry.tools.map((tool) => tool?.manifest?.name || tool?.name || '').filter(Boolean);
  }
  return [];
}

export function createAgentRuntime(options = {}) {
  const sessionStore = options.sessionStore || createSessionStore();
  const planner = options.planner || createRuleBasedPlanner();
  const toolRegistry = options.toolRegistry;
  const logger = options.logger || console;
  const now = typeof options.now === 'function' ? options.now : () => new Date().toISOString();
  const defaultMaxToolCalls = normalizeMaxToolCalls(options.maxToolCalls, 3);

  async function invokeRegisteredTool(toolCall, request) {
    if (!toolRegistry || typeof toolRegistry.getTool !== 'function' || typeof toolRegistry.invokeTool !== 'function') {
      throw new Error('Agent tool registry is not configured.');
    }
    const tool = toolRegistry.getTool(toolCall.tool);
    if (!tool) {
      throw new Error(`Tool is not registered: ${toolCall.tool}`);
    }
    return toolRegistry.invokeTool(toolCall.tool, toolCall.input || {}, {
      requestId: request.requestId,
      sessionId: request.sessionId,
      userId: request.userId,
    });
  }

  async function runAgent(rawRequest = {}) {
    const requestId = typeof rawRequest.requestId === 'string' && rawRequest.requestId ? rawRequest.requestId : createRequestId();
    const input = typeof rawRequest.input === 'string' ? rawRequest.input.trim() : '';
    const maxToolCalls = normalizeMaxToolCalls(rawRequest.maxToolCalls, defaultMaxToolCalls);
    const toolCalls = [];
    const toolResults = [];
    let session = null;

    try {
      if (!input) {
        throw new Error('Agent input is required.');
      }

      session = rawRequest.sessionId
        ? sessionStore.getSession(rawRequest.sessionId) || sessionStore.createSession({ sessionId: rawRequest.sessionId, userId: rawRequest.userId || '' })
        : sessionStore.createSession({ userId: rawRequest.userId || '' });

      sessionStore.appendMessage(session.sessionId, {
        role: 'user',
        content: input,
        createdAt: rawRequest.createdAt || now(),
        metadata: {
          userId: rawRequest.userId || '',
        },
      });

      let finalText = '';
      let messages = sessionStore.listMessages(session.sessionId);
      const availableTools = Array.isArray(rawRequest.availableTools) && rawRequest.availableTools.length > 0
        ? rawRequest.availableTools
        : toolNamesFromRegistry(toolRegistry);

      for (let index = 0; index <= maxToolCalls; index += 1) {
        const action = await planner.plan({
          input,
          messages,
          toolCalls,
          toolResults,
          availableTools,
          maxToolCalls,
          sessionId: session.sessionId,
          requestId,
        });

        if (!isObject(action) || action.type === 'final') {
          finalText = typeof action?.finalText === 'string' ? action.finalText : '';
          sessionStore.appendMessage(session.sessionId, {
            role: 'assistant',
            content: finalText,
            createdAt: now(),
          });
          messages = sessionStore.listMessages(session.sessionId);
          return {
            ok: true,
            sessionId: session.sessionId,
            requestId,
            finalText,
            messages,
            toolCalls,
            toolResults,
            usage: {
              toolCalls: toolCalls.length,
              maxToolCalls,
            },
            error: null,
            metadata: {
              planner: 'rule-based',
            },
          };
        }

        if (action.type !== 'tool_call' || !isObject(action.toolCall)) {
          throw new Error('Planner returned an invalid action.');
        }
        if (toolCalls.length >= maxToolCalls) {
          finalText = 'Stopped after reaching the maximum tool call limit.';
          sessionStore.appendMessage(session.sessionId, {
            role: 'assistant',
            content: finalText,
            createdAt: now(),
          });
          messages = sessionStore.listMessages(session.sessionId);
          return {
            ok: true,
            sessionId: session.sessionId,
            requestId,
            finalText,
            messages,
            toolCalls,
            toolResults,
            usage: {
              toolCalls: toolCalls.length,
              maxToolCalls,
            },
            error: null,
            metadata: {
              stoppedByMaxToolCalls: true,
            },
          };
        }

        const toolCall = action.toolCall;
        toolCalls.push(toolCall);
        sessionStore.appendMessage(session.sessionId, {
          role: 'assistant',
          content: '',
          toolCallId: toolCall.id,
          name: toolCall.tool,
          createdAt: now(),
          metadata: {
            toolCall,
          },
        });

        const toolResult = await invokeRegisteredTool(toolCall, {
          requestId,
          sessionId: session.sessionId,
          userId: rawRequest.userId || '',
        });
        toolResults.push(toolResult);
        sessionStore.appendMessage(session.sessionId, {
          role: 'tool',
          content: JSON.stringify(toolResult.output || toolResult.error || {}),
          name: toolCall.tool,
          toolCallId: toolCall.id,
          createdAt: now(),
          metadata: {
            ok: toolResult.ok,
          },
        });
        messages = sessionStore.listMessages(session.sessionId);
      }

      finalText = 'Stopped after reaching the maximum tool call limit.';
      sessionStore.appendMessage(session.sessionId, {
        role: 'assistant',
        content: finalText,
        createdAt: now(),
      });
      messages = sessionStore.listMessages(session.sessionId);
      return {
        ok: true,
        sessionId: session.sessionId,
        requestId,
        finalText,
        messages,
        toolCalls,
        toolResults,
        usage: {
          toolCalls: toolCalls.length,
          maxToolCalls,
        },
        error: null,
        metadata: {
          stoppedByMaxToolCalls: true,
        },
      };
    } catch (error) {
      logger?.error?.(`agent run failed: ${error?.message || error}`);
      const finalText = buildErrorResponse(error);
      if (session?.sessionId) {
        try {
          sessionStore.appendMessage(session.sessionId, {
            role: 'assistant',
            content: finalText,
            createdAt: now(),
            metadata: {
              error: error?.message || String(error),
            },
          });
        } catch {
          // Session write failures should not hide the structured agent error.
        }
      }
      return {
        ok: false,
        sessionId: session?.sessionId || '',
        requestId,
        finalText,
        messages: session?.sessionId ? sessionStore.listMessages(session.sessionId) : [],
        toolCalls,
        toolResults,
        usage: {
          toolCalls: toolCalls.length,
          maxToolCalls,
        },
        error: {
          code: 'AGENT_RUN_FAILED',
          message: error?.message || String(error),
        },
        metadata: {},
      };
    }
  }

  function getSession(sessionId) {
    return sessionStore.getSession(sessionId);
  }

  function listMessages(sessionId, options = {}) {
    return sessionStore.listMessages(sessionId, options);
  }

  return {
    runAgent,
    getSession,
    listMessages,
  };
}
