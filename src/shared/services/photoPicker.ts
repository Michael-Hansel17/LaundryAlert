import type * as ImagePicker from 'expo-image-picker';
import { logger } from './logger';
import { MAX_PHOTO_CHARS } from '../../features/laundry/data/localLaundryStorage';

export type PhotoResult =
  | { status: 'ok'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'too-large' }
  | { status: 'error'; message: string };
export interface PhotoPicker {
  takePhoto(): Promise<PhotoResult>;
  pickFromLibrary(): Promise<PhotoResult>;
}

type PickerModule = Pick<typeof ImagePicker, 'requestCameraPermissionsAsync' | 'launchCameraAsync' | 'launchImageLibraryAsync'>;
// The original is not read as base64 here: a full-resolution photo is shrunk first.
const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };

// Tried in order until the photo fits MAX_PHOTO_CHARS: longest side in pixels, JPEG quality.
const SIZES = [{ maxSide: 1024, compress: 0.6 }, { maxSide: 800, compress: 0.5 }, { maxSide: 640, compress: 0.4 }];
type PhotoSize = (typeof SIZES)[number];
// Returns the resized photo as base64 JPEG.
export type PhotoEncoder = (asset: ImagePicker.ImagePickerAsset, size: PhotoSize) => Promise<string | undefined>;

const encodeJpeg: PhotoEncoder = async ({ uri, width, height }, { maxSide, compress }) => {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const context = ImageManipulator.manipulate(uri);
  // One side is enough, the other keeps the ratio. Small photos are never enlarged.
  if (Math.max(width, height) > maxSide) context.resize(width >= height ? { width: maxSide } : { height: maxSide });
  const image = await context.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true })).base64;
};

export async function toPhotoResult(result: ImagePicker.ImagePickerResult, encode: PhotoEncoder = encodeJpeg): Promise<PhotoResult> {
  if (result.canceled) return { status: 'cancelled' };
  const asset = result.assets?.[0];
  if (!asset?.uri) return { status: 'error', message: 'Foto tidak dapat dibaca. Silakan coba lagi.' };
  try {
    for (const size of SIZES) {
      const base64 = await encode(asset, size);
      if (!base64) break;
      const uri = `data:image/jpeg;base64,${base64}`;
      if (uri.length <= MAX_PHOTO_CHARS) return { status: 'ok', uri };
      if (size === SIZES[SIZES.length - 1]) return { status: 'too-large' };
    }
  } catch (error) {
    logger.error('foto', 'Foto gagal diperkecil', { error });
  }
  return { status: 'error', message: 'Foto tidak dapat diproses. Coba foto lain.' };
}

// Camera needs permission (asked on first use); the gallery uses the system picker, no permission.
export function createPhotoPicker(injected?: PickerModule, encode?: PhotoEncoder): PhotoPicker {
  // Loaded on first use so the native module is not touched at startup (or in plain Node tests).
  const load = async (): Promise<PickerModule> => injected ?? await import('expo-image-picker');
  const guard = async (source: string, run: () => Promise<PhotoResult>): Promise<PhotoResult> => {
    let result: PhotoResult;
    try { result = await run(); } catch (error) {
      logger.error('foto', `${source} gagal dibuka`, { error });
      return { status: 'error', message: 'Kamera atau galeri tidak tersedia di perangkat ini.' };
    }
    if (result.status === 'ok') logger.info('foto', `Foto dari ${source} dipilih`, { chars: result.uri.length });
    else if (result.status !== 'cancelled') logger.warn('foto', `${source}: ${result.status}`, result.status === 'error' ? { message: result.message } : undefined);
    return result;
  };
  return {
    takePhoto: () => guard('kamera', async () => {
      const picker = await load();
      const permission = await picker.requestCameraPermissionsAsync();
      if (!permission.granted) return { status: 'denied', canAskAgain: permission.canAskAgain };
      return toPhotoResult(await picker.launchCameraAsync(options), encode);
    }),
    pickFromLibrary: () => guard('galeri', async () => toPhotoResult(await (await load()).launchImageLibraryAsync(options), encode)),
  };
}
