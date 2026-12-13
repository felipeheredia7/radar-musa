import { create } from 'zustand'

// Estado da vista local (bairro, produto, parceiro). Seções 1, 4 e 5.

export type LocalStep = 'closed' | 'today' | 'recommend' | 'partners' | 'proposal' | 'customers'
export type SaleMode = 'estoque' | 'afiliada'

interface LocalState {
  step: LocalStep
  productId: string | null
  district: string | null
  businessId: string | null
  saleMode: SaleMode
  /** Lista só com locais ainda não abordados ("Ver salões que ainda não abordei"). */
  onlyNew: boolean
  open: (productId: string) => void
  close: () => void
  selectProduct: (id: string, isCompatible: (businessId: string) => boolean) => void
  selectDistrict: (name: string | null) => void
  showPartners: (onlyNew?: boolean) => void
  openProposal: (businessId: string) => void
  selectBusiness: (id: string | null) => void
  setSaleMode: (m: SaleMode) => void
  reset: () => void
}

const initial = { step: 'closed' as LocalStep, productId: null, district: null, businessId: null, saleMode: 'estoque' as SaleMode, onlyNew: false }

export const useLocal = create<LocalState>()((set) => ({
  ...initial,
  open: (productId) => set((s) => ({ step: s.step === 'closed' ? 'recommend' : s.step, productId: s.productId ?? productId })),
  close: () => set({ step: 'closed', businessId: null }),
  // Trocar de produto nunca mexe em bairro nem câmera; um cartão incompatível aberto se fecha.
  selectProduct: (id, isCompatible) =>
    set((s) => {
      const keep = !!s.businessId && isCompatible(s.businessId)
      // Na proposta, um parceiro incompatível com o novo produto devolve para a lista.
      return { productId: id, businessId: keep ? s.businessId : null, step: s.step === 'proposal' && !keep ? 'partners' : s.step }
    }),
  selectDistrict: (district) => set({ district, businessId: null }),
  showPartners: (onlyNew = false) => set({ step: 'partners', onlyNew }),
  openProposal: (businessId) => set({ step: 'proposal', businessId }),
  selectBusiness: (businessId) => set({ businessId }),
  setSaleMode: (saleMode) => set({ saleMode }),
  reset: () => set(initial),
}))
