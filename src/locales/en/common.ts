import type { common as ko } from '../ko/common'
import type { Msg } from '../types'

export const common: Record<keyof typeof ko, Msg> = {
  'common.ok': 'OK',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.save': 'Save',
  'common.saved': 'Saved',
  'common.delete': 'Delete',
  'common.on': 'On',
  'common.off': 'Off',
  'common.turnOn': 'Turn on',
  'common.turnOff': 'Turn off',
  'common.headphone': 'Headphones',
  'common.iem': 'IEMs',
  'common.help': 'Help',
}
