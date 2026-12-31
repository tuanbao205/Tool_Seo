export {};

declare global {
  interface MuseExtensionProgress {
    phase: string;
    message: string;
    percent?: number;
  }

  interface MuseExtensionReference {
    name: string;
    mime: string;
    dataUrl: string;
  }

  interface MuseExtensionImage {
    dataUrl: string;
    mime: string;
  }

  interface MuseExtensionApi {
    ping(): Promise<{ available: true; origin: string; museAuth: "authenticated" | "unauthenticated" | "unknown" }>;
    openLogin(): Promise<{ opened: true; tabId?: number }>;
    generateImage(options: {
      prompt: string;
      size?: string;
      referenceImages?: MuseExtensionReference[];
      focusMuse?: boolean;
      onProgress?: (progress: MuseExtensionProgress) => void;
    }): Promise<MuseExtensionImage>;
    fileToReference(file: File | Blob): Promise<MuseExtensionReference>;
  }

  interface Window {
    MuseExtension?: MuseExtensionApi;
  }
}
