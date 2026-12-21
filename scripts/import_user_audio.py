"""Import user-selected recordings without changing the source folders.

python scripts/import_user_audio.py --source-root PATH --ffmpeg PATH
"""
import argparse
import hashlib
import json
import pathlib
import subprocess

FILES = {
    'cash': 'BGM/coin-stack ollect and spend.mp3',
    'upgrade': 'BGM/level up.wav',
    'lounge': 'BGM/lounge view.wav',
    'main': 'BGM/Main sound BGM.mp3',
    'telephone': 'BGM/manager room telephone.wav',
    'menu': 'BGM/menu-select.mp3',
    'crowd': 'BGM/mixkit-city-downtown-crowd-ambience-361.wav',
    'door': 'BGM/mixkit-heavy-sliding-door-1523.wav',
    'tournament-intro': 'BGM/tournament.wav',
    'day-street': 'New folder/Busy City Street Daytime.mp3',
    'success': 'New folder/Game Success Sound Alt.mp3',
    'negative': 'New folder/Negative Game Over Beeps.mp3',
    'night-street': 'New folder/Night City Traffic India.mp3',
    'expansion': 'New folder/On expantion.mp3',
    'power-up': 'New folder/Success Power Up Chime.mp3',
    'vip': 'New folder/VIP arrival.mp3',
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-root', type=pathlib.Path, required=True)
    parser.add_argument('--ffmpeg', required=True)
    args = parser.parse_args()
    output = pathlib.Path(__file__).resolve().parents[1] / 'public/assets/audio'
    output.mkdir(parents=True, exist_ok=True)
    records = []
    for name, relative in FILES.items():
        source = args.source_root / relative
        music = name in ('main', 'lounge')
        ambience = name in ('crowd', 'day-street', 'night-street')
        target = -23 if music or ambience else -20
        subprocess.run([args.ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source),
                        '-vn', '-map_metadata', '-1', '-af', f'loudnorm=I={target}:TP=-3:LRA=7',
                        '-ar', '44100', '-ac', '2' if music else '1', '-codec:a', 'libmp3lame',
                        '-b:a', '112k' if music else '64k' if ambience else '96k',
                        str(output / (name + '.mp3'))], check=True)
        records.append({'file': name + '.mp3', 'original': relative,
                        'originalSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
                        'origin': 'User-provided local recording; external author/license not supplied',
                        'edits': 'Full duration retained; loudness normalization; MP3 conversion; metadata removed'})
    (output / 'manifest.json').write_text(json.dumps(records, indent=2), encoding='utf-8')
    print(f'Imported {len(records)} supplied files, {sum(p.stat().st_size for p in output.glob("*.mp3")) / 1048576:.2f} MiB')


if __name__ == '__main__':
    main()
