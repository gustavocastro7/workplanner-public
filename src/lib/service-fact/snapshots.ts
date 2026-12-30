import type mongoose from "mongoose"

interface ClientDoc {
  _id: mongoose.Types.ObjectId
  name: string
  email?: string
  phone?: string
}

interface LocationDoc {
  _id: mongoose.Types.ObjectId
  name: string
  address?: string
  city?: string
  state?: string
}

interface ProviderDoc {
  _id: mongoose.Types.ObjectId
  name: string
}

interface ServiceDoc {
  _id: mongoose.Types.ObjectId
  name: string
  category: string
  estimatedDuration?: number
}

function withDefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T
}

export function buildClientSnapshot(client: ClientDoc) {
  return withDefined({ _id: client._id, name: client.name, email: client.email, phone: client.phone })
}

export function buildLocationSnapshot(location: LocationDoc | null) {
  if (!location) return undefined
  return withDefined({
    _id: location._id,
    name: location.name,
    address: location.address,
    city: location.city,
    state: location.state,
  })
}

export function buildProviderSnapshot(provider: ProviderDoc | null) {
  if (!provider) return undefined
  return { _id: provider._id, name: provider.name }
}

export function buildItemSnapshot(service: ServiceDoc) {
  return {
    serviceId: service._id,
    serviceSnapshot: withDefined({
      name: service.name,
      category: service.category,
      estimatedDuration: service.estimatedDuration,
    }),
  }
}
