import { vehicles, type Vehicle } from './site-data'

/** Frontière du catalogue local. Remplacer ces méthodes par des appels à l'API métier. */
export const catalogService = {
  list(): Vehicle[] { return vehicles },
  get(slug: string): Vehicle | undefined { return vehicles.find(vehicle => vehicle.slug === slug) },
}
