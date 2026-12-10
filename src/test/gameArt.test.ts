import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gameArt, getGameArt } from '@/data/gameArt'
import type { GameId } from '@/types'

interface ExpectedArt {
  id: GameId
  packageName: string
  listingUrl: string
  imageUrl: string
}

const expectedArt: ExpectedArt[] = [
  {
    id: 'codm',
    packageName: 'com.activision.callofduty.shooter',
    listingUrl:
      'https://play.google.com/store/apps/details?id=com.activision.callofduty.shooter&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/cKXlbU72_2wSXdjcD_zPWED3EVaaOQVqqHgiA9JoRQMprYen49arNUMTngcRc9UWLnv-ANT9gyQBDQpvAn61lg=s0',
  },
  {
    id: 'pubgm',
    packageName: 'com.tencent.ig',
    listingUrl: 'https://play.google.com/store/apps/details?id=com.tencent.ig&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/Se7jR6A5R0Mk9ClaIguf46yi2K3k32JsqKb3gAtrktIh3JwnFfxrQRmG9GLvdMpbxbMrReUOxzDkStxGxNo-5Q=s0',
  },
  {
    id: 'freefire',
    packageName: 'com.dts.freefireth',
    listingUrl: 'https://play.google.com/store/apps/details?id=com.dts.freefireth&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/hnnIRd5AAf7T2gWzwki00aA9aWMX9JUbr8N42WjGqSVEq36Ey5_T0GCvyekeBkn_rSknR3vXvF4zTkZh4j-KRw=s0',
  },
  {
    id: 'fc-mobile',
    packageName: 'com.ea.gp.fifamobile',
    listingUrl: 'https://play.google.com/store/apps/details?id=com.ea.gp.fifamobile&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/uT1JkXWK9pv1DWWOuVebnsbATHMZmhG4LUDkvoXne9H2MDF1im00_-U4taZPifIBpJ47sA0i8IoCh5aEVuUG5JI=s0',
  },
  {
    id: 'efootball',
    packageName: 'jp.konami.pesam',
    listingUrl: 'https://play.google.com/store/apps/details?id=jp.konami.pesam&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/jn-jaGEFUPiu0dBP9O6PjiRk-BCwFFLm0RdeOjLH-qLYjhHJlzNBMgl3Sah24htajj67_fdve-DzGsqmMUx1tqQ=s0',
  },
  {
    id: '8ball',
    packageName: 'com.miniclip.eightballpool',
    listingUrl:
      'https://play.google.com/store/apps/details?id=com.miniclip.eightballpool&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/F2_Kbn1-vQePDh_Y0qNCDhkmpEK5qdEyPwcJqwXho54ZVG4w6Szt32VHsyPzeVLPR2kfYI62-hGmNpQoDxS-wQ=s0',
  },
  {
    id: 'chess',
    packageName: 'com.chess',
    listingUrl: 'https://play.google.com/store/apps/details?id=com.chess&hl=en_US',
    imageUrl:
      'https://play-lh.googleusercontent.com/JO7Z75U1oypXpNTAklroO5emKWePni0sK9zn1E_nRgqmbAHoMxz1oQHDfSTpcycdht92dTBejkpEDXttGeCWN74=s0',
  },
]

const creditsPath = path.join(process.cwd(), 'public', 'games', 'CREDITS.md')

describe('official local game artwork', () => {
  it('maps every game to its exact local artwork path and a bundled file', () => {
    for (const { id } of expectedArt) {
      expect(gameArt[id].src, id).toBe(`/games/${id}.jpg`)
      expect(
        existsSync(path.join(process.cwd(), 'public', gameArt[id].src.slice(1))),
        `${gameArt[id].src} must exist in public/`,
      ).toBe(true)
    }
  })

  it('points every game at its official Google Play listing and package', () => {
    for (const { id, packageName } of expectedArt) {
      expect(gameArt[id].packageName, id).toBe(packageName)
      expect(gameArt[id].sourceUrl, id).toMatch(
        /^https:\/\/play\.google\.com\/store\/apps\/details\?id=/,
      )
      expect(gameArt[id].sourceUrl, id).toContain(packageName)
    }
  })

  it('gives every game a non-empty publisher or game label', () => {
    for (const { id } of expectedArt) {
      expect(gameArt[id].sourceName.trim().length, id).toBeGreaterThan(0)
    }
  })

  it('lists every official source URL in the artwork credits', () => {
    const credits = readFileSync(creditsPath, 'utf8')
    for (const { id, listingUrl, imageUrl } of expectedArt) {
      expect(credits, `${id} listing URL`).toContain(listingUrl)
      expect(credits, `${id} image URL`).toContain(imageUrl)
    }
  })

  it('resolves artwork by id and rejects unknown ids', () => {
    expect(getGameArt('codm')).toEqual(gameArt.codm)
    expect(getGameArt(undefined)).toBeUndefined()
    expect(getGameArt('not-a-game')).toBeUndefined()
    expect(getGameArt('toString')).toBeUndefined()
  })
})
