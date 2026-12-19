import { useEffect, useState, useCallback } from 'react'
import { supabase, errorMessage } from './supabase'
import type { Hotel, HotelSettings, RoomCategory, RoomImage, Amenity, RatePlan, AdditionalService, Offer, HotelService, GalleryImage, Faq, Review } from './types'

// Pequena cache em memória para conteúdo público
const cache = new Map<string, unknown>()

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], key?: string) {
  const [data, setData] = useState<T | null>(key && cache.has(key) ? (cache.get(key) as T) : null)
  const [loading, setLoading] = useState(!(key && cache.has(key)))
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    if (!(key && cache.has(key))) setLoading(true)
    fn().then((d) => { if (alive) { setData(d); setError(null); if (key) cache.set(key, d) } })
      .catch((e) => { if (alive) setError(errorMessage(e)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => { if (key) cache.delete(key); setTick((t) => t + 1) }, [key])
  return { data, loading, error, reload, setData }
}

const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw r.error; return r.data as T }

export const api = {
  hotel: async () => ok(await supabase.from('hotels').select('*').limit(1).single()) as Hotel,
  settings: async () => ok(await supabase.from('hotel_settings').select('*').limit(1).single()) as HotelSettings,
  categories: async () => ok(await supabase.from('room_categories').select('*').eq('active', true).order('sort')) as RoomCategory[],
  roomImages: async () => ok(await supabase.from('room_images').select('*').order('sort')) as RoomImage[],
  amenities: async () => ok(await supabase.from('amenities').select('*').order('sort')) as Amenity[],
  roomAmenities: async () => ok(await supabase.from('room_amenities').select('category_id, amenity_id')) as { category_id: string; amenity_id: string }[],
  ratePlans: async () => ok(await supabase.from('rate_plans').select('*').eq('active', true).order('sort')) as RatePlan[],
  extras: async () => ok(await supabase.from('additional_services').select('*').eq('active', true).order('sort')) as AdditionalService[],
  offers: async () => ok(await supabase.from('offers').select('*, promo_codes(code)').eq('active', true).order('sort')) as (Offer & { promo_codes: { code: string } | null })[],
  services: async () => ok(await supabase.from('hotel_services').select('*').eq('active', true).order('sort')) as HotelService[],
  gallery: async () => ok(await supabase.from('gallery_images').select('*').eq('active', true).order('sort')) as GalleryImage[],
  faqs: async () => ok(await supabase.from('faqs').select('*').eq('active', true).order('sort')) as Faq[],
  reviews: async () => ok(await supabase.from('reviews').select('id,guest_name,rating,comment,status,created_at').eq('status', 'approved').order('created_at', { ascending: false }).limit(12)) as Review[],
  content: async (key: string) => (ok(await supabase.from('website_content').select('value').eq('key', key).maybeSingle()) as { value: any } | null)?.value ?? null
}

export const useHotel = () => useAsync(api.hotel, [], 'hotel')
export const useSettings = () => useAsync(api.settings, [], 'settings')
export const useCategories = () => useAsync(api.categories, [], 'categories')
export const useContent = (key: string) => useAsync(() => api.content(key), [key], 'content:' + key)

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data as T
}
