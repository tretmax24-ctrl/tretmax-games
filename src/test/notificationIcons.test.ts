import { render } from '@testing-library/react'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { notificationIcons, notificationTones } from '@/components/ui/notificationIcons'
import type { AppNotification } from '@/types'

const expectedTypes = {
  tournament: true,
  registration: true,
  match: true,
  checkin: true,
  bracket: true,
  result: true,
  team: true,
  invitation: true,
  dispute: true,
  announcement: true,
  reminder: true,
  verification: true,
} satisfies Record<AppNotification['type'], true>

const notificationTypes = Object.keys(expectedTypes) as AppNotification['type'][]

describe('notification presentation maps', () => {
  it('maps every notification type to both an icon and a tone', () => {
    const missingIcons = notificationTypes.filter((type) => !notificationIcons[type])
    const missingTones = notificationTypes.filter((type) => !notificationTones[type])

    expect({ missingIcons, missingTones }).toEqual({ missingIcons: [], missingTones: [] })
  })

  it('presents a dispute with a cautionary tone and a renderable Lucide icon', () => {
    expect(['warning', 'danger']).toContain(notificationTones.dispute)

    const Icon = notificationIcons.dispute
    expect(Icon).toBeDefined()

    const { container } = render(createElement(Icon))
    expect(container.querySelector('svg')).toHaveClass('lucide')
  })
})
