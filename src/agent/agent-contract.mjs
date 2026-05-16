/**
 * @typedef {Object} AgentMessage
 * @property {string} role
 * @property {string} content
 * @property {string} [name]
 * @property {string} [toolCallId]
 * @property {string} [createdAt]
 * @property {Object} [metadata]
 */

/**
 * @typedef {Object} AgentRequest
 * @property {string} input
 * @property {string} [userId]
 * @property {string} [sessionId]
 * @property {string[]} [availableTools]
 * @property {number} [maxToolCalls]
 * @property {string} [createdAt]
 */

/**
 * @typedef {Object} AgentToolCall
 * @property {string} id
 * @property {string} tool
 * @property {Object} input
 * @property {string} reason
 */

/**
 * @typedef {Object} AgentRunResult
 * @property {boolean} ok
 * @property {string} sessionId
 * @property {string} requestId
 * @property {string} finalText
 * @property {AgentMessage[]} messages
 * @property {AgentToolCall[]} toolCalls
 * @property {Object[]} toolResults
 * @property {Object} usage
 * @property {Object|null} error
 * @property {Object} metadata
 */

export const AGENT_RUNTIME_VERSION = '1.0.0';
