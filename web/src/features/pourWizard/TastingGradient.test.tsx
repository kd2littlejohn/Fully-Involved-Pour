import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TastingGradient } from './TastingGradient'

describe('TastingGradient', () => {
  it('renders nothing when there are no tags', () => {
    const { container } = render(<TastingGradient tags={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders only the color bar, without repeating the flavor names', () => {
    const { container } = render(<TastingGradient tags={['Vanilla', 'Oak', 'Cherry']} />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByText('Vanilla')).not.toBeInTheDocument()
  })
})
