import { trustInputSchema, analyzeTrust, sourceRemovalScenarios } from '../../src/lib/trust.js';
import { deterministicRoute } from '../../src/lib/deterministic-route.js';

export const POST = (request: Request) => deterministicRoute(request, trustInputSchema,
  input => ({ packet: input, ...analyzeTrust(input), counterfactuals: sourceRemovalScenarios(input) }));
