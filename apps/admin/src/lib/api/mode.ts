/** "mock" serves each feature's mock.ts instead of calling the API; the unused side is dropped from the build. */
export const isMock = import.meta.env.VITE_API_MODE === 'mock'
