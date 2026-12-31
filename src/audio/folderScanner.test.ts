import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEntriesFromNativeTracks,
  getParentSubfolder,
  isSupportedAudioFile,
  scanFileListAsFolder,
} from './folderScanner';

function makeFakeFile(
  name: string,
  size: number,
  type: string,
  webkitRelativePath: string
): File {
  const file = new File([new Uint8Array(Math.min(size, 4))], name, {
    type,
    lastModified: 1700000000000,
  });
  Object.defineProperty(file, 'size', { value: size });
  Object.defineProperty(file, 'webkitRelativePath', { value: webkitRelativePath });
  return file;
}

test('isSupportedAudioFile detects extensions and audio mime types', () => {
  assert.equal(isSupportedAudioFile('track.mp3'), true);
  assert.equal(isSupportedAudioFile('SONG.FLAC'), true);
  assert.equal(isSupportedAudioFile('clip.m4a'), true);
  assert.equal(isSupportedAudioFile('voice.opus'), true);
  assert.equal(isSupportedAudioFile('unknown', 'audio/mpeg'), true);
  assert.equal(isSupportedAudioFile('cover.jpg', 'image/jpeg'), false);
  assert.equal(isSupportedAudioFile('notes.txt', 'text/plain'), false);
});

test('getParentSubfolder returns nested folders excluding root and filename', () => {
  assert.equal(getParentSubfolder('Music/song.mp3'), undefined);
  assert.equal(getParentSubfolder('Music/Rock/song.mp3'), 'Rock');
  assert.equal(getParentSubfolder('Music/Synth/2026/song.flac'), 'Synth / 2026');
  assert.equal(getParentSubfolder('Music\\Ambient\\rain.ogg'), 'Ambient');
  assert.equal(getParentSubfolder('standalone.mp3'), undefined);
});

test('scanFileListAsFolder filters non-audio, detects folder name, sums size, and sorts', () => {
  const files = [
    makeFakeFile('cover.png', 5000, 'image/png', 'Roadtrip/cover.png'),
    makeFakeFile('Artist B - Zebra.mp3', 2000, 'audio/mpeg', 'Roadtrip/Disc 2/Artist B - Zebra.mp3'),
    makeFakeFile('Artist A - Alpha.flac', 4500, 'audio/flac', 'Roadtrip/Artist A - Alpha.flac'),
    makeFakeFile('readme.txt', 120, 'text/plain', 'Roadtrip/readme.txt'),
  ];

  const result = scanFileListAsFolder(files);

  assert.equal(result.folderName, 'Roadtrip');
  assert.equal(result.entries.length, 2);
  assert.equal(result.totalBytes, 6500);

  // Sorted alphabetically by extracted title
  assert.equal(result.entries[0].track.title, 'Alpha');
  assert.equal(result.entries[0].track.artist, 'Artist A');
  assert.equal(result.entries[0].track.subfolder, undefined);
  assert.equal(result.entries[0].track.source, 'folder');

  assert.equal(result.entries[1].track.title, 'Zebra');
  assert.equal(result.entries[1].track.artist, 'Artist B');
  assert.equal(result.entries[1].track.subfolder, 'Disc 2');
  assert.equal(result.entries[1].track.source, 'folder');
  assert.equal(result.entries[1].file?.name, 'Artist B - Zebra.mp3');
});

test('scanFileListAsFolder handles loose dropped files without webkitRelativePath', () => {
  const files = [makeFakeFile('Solo Track.wav', 1024, 'audio/wav', '')];
  const result = scanFileListAsFolder(files);
  assert.equal(result.folderName, 'Music Folder');
  assert.equal(result.entries.length, 1);
  assert.equal(result.totalBytes, 1024);
  assert.equal(result.entries[0].track.formatLabel, 'WAV');
});

test('buildEntriesFromNativeTracks maps Android SAF tracks with streamUrl and sorts', () => {
  const result = buildEntriesFromNativeTracks([
    {
      id: 'android:2',
      name: 'Synth Wave - Midnight.mp3',
      subfolder: 'Retro',
      mimeType: 'audio/mpeg',
      sizeBytes: 3000,
      lastModified: 1700000000000,
      streamUrl: '/__aether_audio__/2',
    },
    {
      id: 'android:1',
      name: 'Artist A - Dawn.flac',
      subfolder: null,
      mimeType: 'audio/flac',
      sizeBytes: 7000,
      lastModified: 1700000000000,
      streamUrl: '/__aether_audio__/1',
    },
  ]);

  assert.equal(result.entries.length, 2);
  assert.equal(result.totalBytes, 10000);
  assert.equal(result.entries[0].track.title, 'Dawn');
  assert.equal(result.entries[0].track.subfolder, undefined);
  assert.equal(result.entries[0].streamUrl, '/__aether_audio__/1');
  assert.equal(result.entries[1].track.title, 'Midnight');
  assert.equal(result.entries[1].track.subfolder, 'Retro');
  assert.equal(result.entries[1].streamUrl, '/__aether_audio__/2');
});

