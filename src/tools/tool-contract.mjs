/**
 * Tool manifest contract for the local tool service.
 *
 * @typedef {Object} ToolManifest
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {string} version
 * @property {Object} inputSchema
 * @property {Object} outputSchema
 * @property {Object} safety
 * @property {Object[]} examples
 */

/**
 * @typedef {Object} ToolInvocation
 * @property {string} tool
 * @property {Object} input
 * @property {string} [requestId]
 * @property {string} [userId]
 * @property {string} [sessionId]
 * @property {string} [createdAt]
 */

/**
 * @typedef {Object} ToolResult
 * @property {boolean} ok
 * @property {string} tool
 * @property {string} [requestId]
 * @property {*} output
 * @property {*} error
 * @property {Object} [metadata]
 */

/**
 * @typedef {Object} ToolSafety
 * @property {boolean} publicWebOnly
 * @property {boolean} noLogin
 * @property {boolean} noCaptchaBypass
 * @property {boolean} noProxyRotation
 * @property {boolean} noPrivateNetworkAccess
 * @property {boolean} requiresApproval
 */

export const TOOL_PROTOCOL_VERSION = '1.0.0';
