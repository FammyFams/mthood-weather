import { snapshot } from '../../lib/data.ts';

// Keep five-minute tab checks small, even on mobile connections.
export function GET() {
  return Response.json({ generatedAt: snapshot.generatedAt });
}
