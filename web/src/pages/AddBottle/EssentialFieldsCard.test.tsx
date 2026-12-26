import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { matchIowaName, type IowaListing, type IowaMatch } from '../../features/barcode/iowaNameMatch'
import { EssentialFieldsCard, type EssentialFieldsValues } from './EssentialFieldsCard'

const mockLookup = vi.fn()
const mockLookupDistillery = vi.fn().mockResolvedValue({ known: false })

vi.mock('../../data/repositories/ai', () => ({
  lookupBottleInfo: (...args: unknown[]) => mockLookup(...args),
  lookupDistillery: (...args: unknown[]) => mockLookupDistillery(...args),
}))

vi.mock('../../features/barcode/iowaNameMatch', () => ({
  matchIowaName: vi.fn(),
  iowaCredit: { publisher: 'Iowa Alcohol Operations Bureau', source: 'https://example.com', license: 'https://example.com/l', reportAsOf: '2026-12-01' },
}))
const mockMatch = vi.mocked(matchIowaName)

const baseValues: EssentialFieldsValues = {
  name: '',
  distillery: '',
  type: '',
  proof: '',
  bottleSize: '',
  ageStatement: '',
  region: '',
  mashBillCorn: '',
  mashBillRyeWheat: '',
  mashBillMalted: '',
}

beforeEach(() => {
  mockMatch.mockReset().mockReturnValue({ kind: 'none' })
  mockLookup.mockReset()
  mockLookupDistillery.mockReset()
  mockLookupDistillery.mockResolvedValue({ known: false })
})

describe('EssentialFieldsCard', () => {
  it('reports field changes via onChange', async () => {
    const onChange = vi.fn()
    render(<EssentialFieldsCard values={baseValues} onChange={onChange} />)

    await userEvent.type(screen.getByLabelText('Bottle name', { exact: false }), 'E')

    expect(onChange).toHaveBeenCalledWith({ name: 'E' })
  })

  it('reports the bottle size in ml via onChange', async () => {
    const onChange = vi.fn()
    render(<EssentialFieldsCard values={baseValues} onChange={onChange} />)

    await userEvent.type(screen.getByLabelText('Bottle size (ml)'), '7')

    expect(onChange).toHaveBeenCalledWith({ bottleSize: '7' })
  })

  it('shows the name error when provided', () => {
    render(<EssentialFieldsCard values={baseValues} onChange={vi.fn()} nameError="Bottle name is required." />)

    expect(screen.getByRole('alert')).toHaveTextContent('Bottle name is required.')
  })

  it('disables Ask AI until the name is at least 3 characters', () => {
    render(<EssentialFieldsCard values={{ ...baseValues, name: 'Ea' }} onChange={vi.fn()} />)

    expect(screen.getByRole('button', { name: /Ask AI to fill in the rest/ })).toBeDisabled()
  })

  it('fills in empty fields from a successful Ask AI lookup, without overwriting existing values', async () => {
    mockLookup.mockResolvedValue({
      known: true,
      distillery: 'Buffalo Trace',
      type: 'Bourbon',
      region: 'Kentucky',
      proof: 90,
      ageStatement: '10 Year',
      mashBillCorn: 75,
      mashBillRyeWheat: 21,
      mashBillMalted: 4,
    })
    const onChange = vi.fn()
    render(
      <EssentialFieldsCard
        values={{ ...baseValues, name: 'Eagle Rare', type: 'Rye' }}
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))

    expect(mockLookup).toHaveBeenCalledWith('Eagle Rare')
    expect(await screen.findByText(/AI filled in Buffalo Trace/)).toBeInTheDocument()
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        distillery: 'Buffalo Trace',
        type: 'Rye',
        region: 'Kentucky',
        proof: '90',
        ageStatement: '10 Year',
        mashBillCorn: '75',
        mashBillRyeWheat: '21',
        mashBillMalted: '4',
      }),
    )
  })

  it('shows a status message when Ask AI has no match', async () => {
    mockLookup.mockResolvedValue({ known: false })
    render(<EssentialFieldsCard values={{ ...baseValues, name: 'Made Up Bottle' }} onChange={vi.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))

    expect(await screen.findByText('No close match yet. Keep typing, or save it manually.')).toBeInTheDocument()
  })

  it('never overwrites an existing mash bill value, even when AI returns a different one', async () => {
    mockLookup.mockResolvedValue({ known: true, mashBillCorn: 51, mashBillRyeWheat: 39, mashBillMalted: 10 })
    const onChange = vi.fn()
    render(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare', mashBillCorn: '75' }} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))

    expect(await screen.findByText(/AI filled in/)).toBeInTheDocument()
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ mashBillCorn: '75', mashBillRyeWheat: '39', mashBillMalted: '10' }),
    )
  })

  it('fetches and shows a brief distillery bio right after AI fills in the distillery', async () => {
    mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace' })
    mockLookupDistillery.mockResolvedValue({
      known: true,
      location: 'Frankfort, Kentucky',
      founded: 1857,
      parentCompany: 'Sazerac Company',
      description: 'One of the oldest continuously operating distilleries in the US.',
    })
    const onChange = vi.fn()
    const { rerender } = render(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare' }} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))
    expect(await screen.findByText(/AI filled in Buffalo Trace/)).toBeInTheDocument()
    expect(mockLookupDistillery).toHaveBeenCalledWith('Buffalo Trace')

    // The bio is keyed to the current distillery value — it only appears once
    // the parent has applied the AI's patch, same as AddBottlePage's real onChange.
    rerender(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare', distillery: 'Buffalo Trace' }} onChange={onChange} />)

    expect(await screen.findByText(/One of the oldest continuously operating distilleries/)).toBeInTheDocument()
    expect(screen.getByText('Frankfort, Kentucky · founded 1857 · owned by Sazerac Company')).toBeInTheDocument()
  })

  it('does not fetch a distillery bio when the distillery was already filled in before asking AI', async () => {
    mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace', type: 'Bourbon' })
    render(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare', distillery: 'Buffalo Trace' }} onChange={vi.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))
    await screen.findByText(/AI filled in/)

    expect(mockLookupDistillery).not.toHaveBeenCalled()
  })

  it('shows nothing when the distillery bio lookup comes back unknown', async () => {
    mockLookup.mockResolvedValue({ known: true, distillery: 'Some New Craft Distillery' })
    mockLookupDistillery.mockResolvedValue({ known: false })
    const onChange = vi.fn()
    const { rerender } = render(<EssentialFieldsCard values={{ ...baseValues, name: 'Craft Bottle' }} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: /Ask AI to fill in the rest/ }))
    await screen.findByText(/AI filled in Some New Craft Distillery/)
    rerender(<EssentialFieldsCard values={{ ...baseValues, name: 'Craft Bottle', distillery: 'Some New Craft Distillery' }} onChange={onChange} />)

    await waitFor(() => expect(mockLookupDistillery).toHaveBeenCalledWith('Some New Craft Distillery'))
    expect(screen.queryByText(/founded/)).not.toBeInTheDocument()
  })

  describe('auto-run', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('keeps a catalog handoff editable without automatically requesting AI', async () => {
      render(<EssentialFieldsCard catalogSelection values={{ ...baseValues, name: 'Catalog release' }} onChange={vi.fn()} />)
      await vi.advanceTimersByTimeAsync(900)
      expect(mockLookup).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: /Ask AI to fill in the rest/ })).toBeEnabled()
    })

    it('fires the lookup on its own once the name settles, with no button click', async () => {
      mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace' })
      const onChange = vi.fn()
      const { rerender } = render(<EssentialFieldsCard values={baseValues} onChange={onChange} />)

      // Simulates the name field settling on its final value, the way real
      // typing eventually does — no button ever gets clicked in this test.
      rerender(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare' }} onChange={onChange} />)
      expect(mockLookup).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(900)

      expect(mockLookup).toHaveBeenCalledWith('Eagle Rare')
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ distillery: 'Buffalo Trace' }))
    })

    it('stays silent (no "no match" message) when the auto-run finds nothing', async () => {
      mockLookup.mockResolvedValue({ known: false })
      render(<EssentialFieldsCard values={{ ...baseValues, name: 'Some Obscure Bottle' }} onChange={vi.fn()} />)

      await vi.advanceTimersByTimeAsync(900)

      expect(mockLookup).toHaveBeenCalledWith('Some Obscure Bottle')
      expect(screen.queryByText('No close match yet. Keep typing, or save it manually.')).not.toBeInTheDocument()
    })

    it('does not re-run for a name it has already auto-looked-up', async () => {
      mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace' })
      const { rerender } = render(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare' }} onChange={vi.fn()} />)

      await vi.advanceTimersByTimeAsync(900)
      expect(mockLookup).toHaveBeenCalledTimes(1)

      // A patch fills in distillery but the name itself is unchanged — a
      // parent re-render with the same name must not refire the lookup.
      rerender(<EssentialFieldsCard values={{ ...baseValues, name: 'Eagle Rare', distillery: 'Buffalo Trace' }} onChange={vi.fn()} />)
      await vi.advanceTimersByTimeAsync(900)

      expect(mockLookup).toHaveBeenCalledTimes(1)
    })

    it('does not auto-run when every fillable field is already populated', async () => {
      render(
        <EssentialFieldsCard
          values={{
            name: 'Eagle Rare',
            distillery: 'Buffalo Trace',
            type: 'Bourbon',
            proof: '90',
            bottleSize: '750',
            ageStatement: '10 Year',
            region: 'Kentucky',
            mashBillCorn: '75',
            mashBillRyeWheat: '21',
            mashBillMalted: '4',
          }}
          onChange={vi.fn()}
        />,
      )

      await vi.advanceTimersByTimeAsync(900)

      expect(mockLookup).not.toHaveBeenCalled()
    })
  })

  describe('Iowa catalog', () => {
    const weller: IowaListing = { key: 'w', name: 'Weller 12YR', type: 'Bourbon', proof: 90, proofVaries: false, ageStatement: '12 years', sizes: [750] }
    const barrelProof: IowaListing = { key: 'e', name: 'Elijah Craig Barrel Proof', type: 'Bourbon', proof: null, proofVaries: true, ageStatement: null, sizes: [750] }

    // A form that keeps what it's given, like AddBottlePage.
    function Form({ initial }: { initial: Partial<EssentialFieldsValues> }) {
      const [values, setValues] = useState({ ...baseValues, ...initial })
      return <EssentialFieldsCard values={values} onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))} />
    }
    const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label, { exact: false }).value
    const ask = () => userEvent.click(screen.getByRole('button', { name: /Ask AI/ }))

    it('fills type, proof, size and age from a clear match, and AXE fills the rest', async () => {
      mockMatch.mockReturnValue({ kind: 'clear', listing: weller })
      mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace', region: 'Kentucky', type: 'Wheated', proof: 95 })
      render(<Form initial={{ name: 'Weller 12' }} />)
      await ask()
      await screen.findByText(/AI filled in Buffalo Trace/)
      expect([field('Type'), field('Proof'), field('Bottle size'), field('Age statement')]).toEqual(['Bourbon', '90', '750', '12 years'])
      expect([field('Distillery'), field('Region')]).toEqual(['Buffalo Trace', 'Kentucky'])
      expect(screen.getByText('Weller 12YR')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument()
    })

    it('never replaces what the label or the user already gave', async () => {
      mockMatch.mockReturnValue({ kind: 'clear', listing: weller })
      mockLookup.mockResolvedValue({ known: false })
      render(<Form initial={{ name: 'Weller 12', proof: '91', ageStatement: '12 Year' }} />)
      await ask()
      await screen.findByText('Weller 12YR')
      expect([field('Proof'), field('Age statement'), field('Bottle size')]).toEqual(['91', '12 Year', '750'])
      expect(mockMatch).toHaveBeenCalledWith('Weller 12', expect.objectContaining({ proof: 91 }))
    })

    it('leaves a varying proof blank for the label, even when AXE offers one', async () => {
      mockMatch.mockReturnValue({ kind: 'clear', listing: barrelProof })
      mockLookup.mockResolvedValue({ known: true, distillery: 'Heaven Hill', proof: 120 })
      render(<Form initial={{ name: 'Elijah Craig Barrel Proof' }} />)
      await ask()
      await screen.findByText(/AI filled in Heaven Hill/)
      expect(field('Proof')).toBe('')
      expect(screen.getByText(/Enter the proof on your label/)).toBeInTheDocument()
    })

    it('asks which listing is yours, fills nothing from Iowa until told, then replaces only looked-up details', async () => {
      const match: IowaMatch = { kind: 'choices', listings: [weller, barrelProof], more: false }
      mockMatch.mockReturnValue(match)
      mockLookup.mockResolvedValue({ known: true, distillery: 'Buffalo Trace', proof: 107 })
      render(<Form initial={{ name: 'Weller' }} />)
      await ask()
      await screen.findByText(/AI filled in/)
      expect([field('Proof'), field('Bottle size')]).toEqual(['107', ''])
      await userEvent.click(screen.getByRole('button', { name: /Weller 12YR/ }))
      expect([field('Proof'), field('Bottle size'), field('Distillery')]).toEqual(['90', '750', 'Buffalo Trace'])
    })

    it('None of these puts the list away and changes nothing', async () => {
      mockMatch.mockReturnValue({ kind: 'choices', listings: [weller], more: false })
      mockLookup.mockResolvedValue({ known: false })
      render(<Form initial={{ name: 'Weller' }} />)
      await ask()
      await userEvent.click(await screen.findByRole('button', { name: 'None of these' }))
      expect(screen.queryByText('Is this your bottle?')).not.toBeInTheDocument()
      expect([field('Type'), field('Proof'), field('Bottle size')]).toEqual(['', '', ''])
    })

    it('asks for the size when it comes in several', async () => {
      mockMatch.mockReturnValue({ kind: 'clear', listing: { ...weller, sizes: [750, 1000] } })
      mockLookup.mockResolvedValue({ known: false })
      render(<Form initial={{ name: 'Weller 12' }} />)
      await ask()
      const large = await screen.findByRole('button', { name: '1 L' })
      expect(field('Bottle size')).toBe('')
      await userEvent.click(large)
      expect(field('Bottle size')).toBe('1000')
    })

    it('swaps details from an earlier match when the name is finished', async () => {
      mockMatch.mockImplementation((name) => (name === 'Weller 12' ? { kind: 'clear', listing: weller } : { kind: 'none' }))
      mockLookup.mockResolvedValue({ known: false })
      render(<Form initial={{ name: 'Weller 12' }} />)
      await ask()
      await screen.findByText('Weller 12YR')
      expect(field('Proof')).toBe('90')
      await userEvent.type(screen.getByLabelText('Bottle name', { exact: false }), ' Millennium')
      expect(screen.queryByText('Weller 12YR')).not.toBeInTheDocument()
      await waitFor(() => expect(field('Proof')).toBe(''), { timeout: 3000 })
    })

    it('keeps what the user types while a lookup is running', async () => {
      let answer: (value: unknown) => void = () => {}
      mockLookup.mockReturnValue(new Promise((resolve) => (answer = resolve)))
      render(<Form initial={{ name: 'Eagle Rare' }} />)
      await ask()
      await userEvent.type(screen.getByLabelText('Proof'), '101')
      answer({ known: true, distillery: 'Buffalo Trace', proof: 90 })
      await screen.findByText(/AI filled in Buffalo Trace/)
      expect(field('Proof')).toBe('101')
    })
  })
})

it('selects a producer listing without AI and keeps manual proof', async () => {
  function Form() {
    const [values, set] = useState({ ...baseValues, proof: '95' })
    return <EssentialFieldsCard values={values} onChange={patch => set(v => ({ ...v, ...patch }))} />
  }
  render(<Form />)
  await userEvent.type(screen.getByPlaceholderText('Eagle Rare 10 Year'), 'short barrel')
  await userEvent.click(screen.getByRole('button', { name: 'Shortbarrel Four Grain Bourbon' }))
  expect(screen.getByDisplayValue('Shortbarrel Four Grain Bourbon')).toBeInTheDocument()
  expect(screen.getByDisplayValue('95')).toBeInTheDocument()
  expect(screen.getByDisplayValue('750')).toBeInTheDocument()
  expect(mockLookup).not.toHaveBeenCalled()
})
