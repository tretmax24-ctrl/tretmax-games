import type { GameId } from '@/types'

export interface GameArt {
  src: string
  sourceUrl: string
  sourceName: string
  packageName: string
}

/**
 * Official local artwork for each supported game.
 *
 * Images are bundled from the official Google Play listings and referenced
 * only from local paths. Publisher CDNs are never hotlinked at runtime.
 */
export const gameArt: Record<GameId, GameArt> = {
  codm: {
    src: '/games/codm.jpg',
    sourceUrl:
      'https://play.google.com/store/apps/details?id=com.activision.callofduty.shooter&hl=en_US',
    sourceName: 'Call of Duty: Mobile by Activision',
    packageName: 'com.activision.callofduty.shooter',
  },
  pubgm: {
    src: '/games/pubgm.jpg',
    sourceUrl: 'https://play.google.com/store/apps/details?id=com.tencent.ig&hl=en_US',
    sourceName: 'PUBG MOBILE by Level Infinite',
    packageName: 'com.tencent.ig',
  },
  freefire: {
    src: '/games/freefire.jpg',
    sourceUrl: 'https://play.google.com/store/apps/details?id=com.dts.freefireth&hl=en_US',
    sourceName: 'Free Fire by Garena',
    packageName: 'com.dts.freefireth',
  },
  'fc-mobile': {
    src: '/games/fc-mobile.jpg',
    sourceUrl: 'https://play.google.com/store/apps/details?id=com.ea.gp.fifamobile&hl=en_US',
    sourceName: 'FC Mobile by EA SPORTS',
    packageName: 'com.ea.gp.fifamobile',
  },
  efootball: {
    src: '/games/efootball.jpg',
    sourceUrl: 'https://play.google.com/store/apps/details?id=jp.konami.pesam&hl=en_US',
    sourceName: 'eFootball by KONAMI',
    packageName: 'jp.konami.pesam',
  },
  '8ball': {
    src: '/games/8ball.jpg',
    sourceUrl:
      'https://play.google.com/store/apps/details?id=com.miniclip.eightballpool&hl=en_US',
    sourceName: '8 Ball Pool by Miniclip',
    packageName: 'com.miniclip.eightballpool',
  },
  chess: {
    src: '/games/chess.jpg',
    sourceUrl: 'https://play.google.com/store/apps/details?id=com.chess&hl=en_US',
    sourceName: 'Chess.com by Chess.com',
    packageName: 'com.chess',
  },
}

export function getGameArt(id: string | undefined): GameArt | undefined {
  if (!id || !Object.hasOwn(gameArt, id)) return undefined
  return gameArt[id as GameId]
}
