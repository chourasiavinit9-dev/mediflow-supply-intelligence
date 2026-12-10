// Initial facility medicine batch inventory specifications for the simulated dataset.
import { SIMULATION_REFERENCE_DATE } from '../constants'
import type { BatchRecord } from '../types'
import { addDaysIso } from './dateUtils'

type CompactBatchTuple = [string, string, string, number, number, string]

const COMPACT_BATCHES: CompactBatchTuple[] = [
  ['BAT-A-X1', 'FAC-A', 'MED-X', 5, 45, 'LOT-AX1'],
  ['BAT-B-X1', 'FAC-B', 'MED-X', 60, 25, 'LOT-BX1'],
  ['BAT-B-X2', 'FAC-B', 'MED-X', 40, 120, 'LOT-BX2'],
  ['BAT-C-X1', 'FAC-C', 'MED-X', 20, 50, 'LOT-CX1'],
  ['BAT-A-Y1', 'FAC-A', 'MED-Y', 45, 28, 'LOT-AY1'],
  ['BAT-A-Y2', 'FAC-A', 'MED-Y', 35, 110, 'LOT-AY2'],
  ['BAT-B-Y1', 'FAC-B', 'MED-Y', 10, 55, 'LOT-BY1'],
  ['BAT-C-Y1', 'FAC-C', 'MED-Y', 15, 48, 'LOT-CY1'],
  ['BAT-A-Z1', 'FAC-A', 'MED-Z', 20, 65, 'LOT-AZ1'],
  ['BAT-B-Z1', 'FAC-B', 'MED-Z', 15, 60, 'LOT-BZ1'],
  ['BAT-C-Z1', 'FAC-C', 'MED-Z', 70, 30, 'LOT-CZ1'],
  ['BAT-C-Z2', 'FAC-C', 'MED-Z', 50, 140, 'LOT-CZ2'],
  ['BAT-D-X1', 'FAC-D', 'MED-X', 28, 70, 'LOT-DX1'],
  ['BAT-D-Y1', 'FAC-D', 'MED-Y', 9, 42, 'LOT-DY1'],
  ['BAT-D-Z1', 'FAC-D', 'MED-Z', 48, 90, 'LOT-DZ1'],
  ['BAT-E-W1', 'FAC-E', 'MED-W', 10, 38, 'LOT-EW1'],
  ['BAT-B-W1', 'FAC-B', 'MED-W', 55, 24, 'LOT-BW1'],
  ['BAT-F-W1', 'FAC-F', 'MED-W', 8, -2, 'LOT-FW0'],
  ['BAT-F-W2', 'FAC-F', 'MED-W', 18, 36, 'LOT-FW2'],
  ['BAT-A-W1', 'FAC-A', 'MED-W', 36, 75, 'LOT-AW1'],
  ['BAT-C-W1', 'FAC-C', 'MED-W', 42, 85, 'LOT-CW1'],
  ['BAT-D-W1', 'FAC-D', 'MED-W', 30, 95, 'LOT-DW1'],
  ['BAT-E-X1', 'FAC-E', 'MED-X', 32, 80, 'LOT-EX1'],
  ['BAT-E-Z1', 'FAC-E', 'MED-Z', 44, 88, 'LOT-EZ1'],
  ['BAT-F-X1', 'FAC-F', 'MED-X', 14, 45, 'LOT-FX1'],
  ['BAT-F-Y1', 'FAC-F', 'MED-Y', 12, 40, 'LOT-FY1'],
  ['BAT-F-Z1', 'FAC-F', 'MED-Z', 18, 52, 'LOT-FZ1'],
]

export function buildSeedBatches(): BatchRecord[] {
  return COMPACT_BATCHES.map(([id, facilityId, medicineId, quantity, offsetDays, lotNumber]) => ({
    id,
    facilityId,
    medicineId,
    quantity,
    expiryDate: addDaysIso(SIMULATION_REFERENCE_DATE, offsetDays),
    lotNumber,
  }))
}
