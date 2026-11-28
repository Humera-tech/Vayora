/**
 * API: signup, login, me, forgot-password, reset-password.
 * TODO (later phase): updateMe (PATCH /users/me).
 */
import { api } from './client'
import type { AuthResponse, MessageResponse, User } from '../types'

export interface SignupPayload {
  full_name: string
  email: string
  password: string
}

export interface LoginPayload {
  email: string
  password: string
}

export async function signup(payload: SignupPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/signup', payload)
  return data
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', payload)
  return data
}

export async function me(): Promise<User> {
  const { data } = await api.get<User>('/auth/me')
  return data
}

export async function requestPasswordReset(email: string): Promise<MessageResponse> {
  const { data } = await api.post<MessageResponse>('/auth/forgot-password', { email })
  return data
}

export async function resetPassword(token: string, newPassword: string): Promise<MessageResponse> {
  const { data } = await api.post<MessageResponse>('/auth/reset-password', { token, new_password: newPassword })
  return data
}
