import { nip19 } from 'nostr-tools';
import { nostrRelays } from '../env.js';

export type NostrLinks = {
  nevent: string;
  njumpUrl: string;
  relays: string[];
};

export function buildNostrLinks(args: {
  eventId: string;
  authorPubkeyHex: string;
}): NostrLinks {
  const nevent = nip19.neventEncode({
    id: args.eventId,
    relays: nostrRelays,
    author: args.authorPubkeyHex,
  });
  return {
    nevent,
    njumpUrl: `https://njump.me/${nevent}`,
    relays: nostrRelays,
  };
}
