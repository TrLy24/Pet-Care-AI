import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { Alert, Platform } from 'react-native';
import { supabase } from '../remote/supabaseClient';

export interface PickedImage {
  uri: string;
  name: string;
  mimeType: string;
  /** Raw base64 (no data: prefix) when the picker provided it. Used for reliable native uploads. */
  base64?: string;
}

export interface PickImageOptions {
  aspect: [number, number];
}

export async function pickImage(
  options: PickImageOptions = { aspect: [4, 3] },
): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Vui lòng cấp quyền truy cập thư viện ảnh.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: options.aspect,
    quality: 0.75,
    // May be empty on Android when allowsEditing is on; the upload code reads the file itself as a fallback.
    base64: Platform.OS !== 'web',
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  const asset = result.assets[0];
  const mimeType = asset.mimeType || 'image/jpeg';
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return {
    uri: asset.uri,
    name: `image-${Date.now()}.${extension}`,
    mimeType,
    base64: asset.base64 ?? undefined,
  };
}

const BASE64_LOOKUP = (() => {
  const table = new Uint8Array(128);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < chars.length; i++) {
    table[chars.charCodeAt(i)] = i;
  }
  return table;
})();

function base64ToBytes(input: string): Uint8Array {
  const payload = input.includes(',') ? input.slice(input.indexOf(',') + 1) : input;
  const clean = payload.replace(/[^A-Za-z0-9+/]/g, '');
  const length = clean.length;
  const outLength = Math.floor((length * 3) / 4);
  const bytes = new Uint8Array(outLength);
  let position = 0;

  for (let i = 0; i < length; i += 4) {
    const a = BASE64_LOOKUP[clean.charCodeAt(i)];
    const b = BASE64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = i + 2 < length ? BASE64_LOOKUP[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < length ? BASE64_LOOKUP[clean.charCodeAt(i + 3)] : 0;

    if (position < outLength) bytes[position++] = (a << 2) | (b >> 4);
    if (position < outLength) bytes[position++] = ((b & 15) << 4) | (c >> 2);
    if (position < outLength) bytes[position++] = ((c & 3) << 6) | d;
  }

  return bytes;
}

/** Read a local file (file:// or content://) on native using XMLHttpRequest. */
function readUriWithXhr(uri: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      const response = xhr.response as ArrayBuffer | null;
      if (response && response.byteLength > 0) {
        resolve(new Uint8Array(response));
      } else {
        reject(new Error('Empty file'));
      }
    };
    xhr.onerror = () => reject(new Error('XHR failed'));
    xhr.responseType = 'arraybuffer';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

/** Read a local file with the expo-file-system File API (SDK 54+). Most reliable on Android. */
async function readUriWithFileSystem(uri: string): Promise<Uint8Array> {
  const bytes = await new File(uri).bytes();
  if (bytes.length === 0) throw new Error('Empty file');
  return bytes;
}

/** Read a local file as base64 with the legacy expo-file-system API, then decode it. */
async function readUriWithLegacyFileSystem(uri: string): Promise<Uint8Array> {
  const b64 = await LegacyFileSystem.readAsStringAsync(uri, {
    encoding: LegacyFileSystem.EncodingType.Base64,
  });
  const bytes = base64ToBytes(b64);
  if (bytes.length === 0) throw new Error('Empty file');
  return bytes;
}

interface ReadResult {
  bytes: Uint8Array | null;
  failures: string[];
}

function short(value: unknown): string {
  return String(value).replace(/\s+/g, ' ').slice(0, 200);
}

async function tryReadImageBytes(image: PickedImage): Promise<ReadResult> {
  const failures: string[] = [];

  if (image.base64) {
    try {
      const bytes = base64ToBytes(image.base64);
      if (bytes.length > 0) return { bytes, failures };
      failures.push('b64:empty');
    } catch (error) {
      failures.push(`b64:${short(error)}`);
    }
  } else {
    failures.push('b64:none');
  }

  if (Platform.OS !== 'web') {
    // 1) expo-file-system File API (SDK 54+)
    try {
      return { bytes: await readUriWithFileSystem(image.uri), failures };
    } catch (error) {
      failures.push(`fs:${short(error)}`);
    }

    // 2) expo-file-system legacy API (base64)
    try {
      return { bytes: await readUriWithLegacyFileSystem(image.uri), failures };
    } catch (error) {
      failures.push(`fs-legacy:${short(error)}`);
    }

    // 3) XHR
    try {
      return { bytes: await readUriWithXhr(image.uri), failures };
    } catch (error) {
      failures.push(`xhr:${short(error)}`);
    }
  }

  // 4) fetch (works on web and for some native URIs)
  try {
    const response = await fetch(image.uri);
    if (response.ok || response.status === 0) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 0) return { bytes, failures };
      failures.push('fetch:empty');
    } else {
      failures.push(`fetch:status${response.status}`);
    }
  } catch (error) {
    failures.push(`fetch:${short(error)}`);
  }

  return { bytes: null, failures };
}

export async function uploadImage(
  bucket: 'memory-gallery' | 'encyclopedia-images',
  path: string,
  image: PickedImage,
): Promise<string> {
  const { bytes, failures } = await tryReadImageBytes(image);

  if (!bytes) {
    console.warn('[ImageUpload] Cannot read image', {
      uri: image.uri,
      platform: Platform.OS,
      failures,
    });
    // TODO(debug): remove this dialog once the Android upload issue is fixed.
    if (Platform.OS !== 'web') {
      Alert.alert('Chi tiết lỗi ảnh', `${failures.join('\n')}\nuri: ${image.uri}`);
    }
    throw new Error('Không thể đọc ảnh đã chọn. Vui lòng chọn lại ảnh.');
  }

  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: image.mimeType,
    upsert: false,
  });
  if (error) {
    console.warn('[ImageUpload] Upload failed', { bucket, path, message: error.message });
    throw new Error(error.message);
  }
  return path;
}

export async function createSignedImageUrl(
  bucket: 'memory-gallery' | 'encyclopedia-images',
  path: string,
): Promise<string | null> {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
  if (error) {
    throw new Error(error.message);
  }
  return data?.signedUrl ?? null;
}

export async function removeStoredImages(
  bucket: 'memory-gallery' | 'encyclopedia-images',
  paths: string[],
): Promise<void> {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (uniquePaths.length === 0) return;

  const { error } = await supabase.storage.from(bucket).remove(uniquePaths);
  if (error) {
    throw new Error(error.message);
  }
} 