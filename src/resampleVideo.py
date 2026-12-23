import os
import sys
from fractions import Fraction
import av


def resample_video(src_path: str, target_fps: int) -> str:
    if not os.path.isfile(src_path):
        raise FileNotFoundError(f"Video not found: {src_path}")
    target_fps = int(target_fps)
    if target_fps <= 0 or target_fps > 120:
        raise ValueError(f"Invalid target_fps: {target_fps}")

    root, ext = os.path.splitext(src_path)
    tmp_path = f"{root}.tmp_{target_fps}fps{ext or '.mp4'}"

    with av.open(src_path, mode="r") as inp:
        in_v = next((s for s in inp.streams if s.type == "video"), None)
        in_a = next((s for s in inp.streams if s.type == "audio"), None)
        if in_v is None:
            raise RuntimeError("No video stream found")

        in_fps = float(in_v.average_rate or in_v.base_rate or 24)
        if abs(in_fps - target_fps) < 0.2:
            return src_path

        width = in_v.codec_context.width
        height = in_v.codec_context.height

        with av.open(tmp_path, mode="w") as out:
            out_v = out.add_stream("libx264", rate=Fraction(target_fps, 1))
            out_v.width = width
            out_v.height = height
            out_v.pix_fmt = "yuv420p"
            out_v.options = {"crf": "18", "preset": "fast", "movflags": "+faststart"}

            out_a = None
            if in_a is not None:
                try:
                    out_a = out.add_stream_from_template(in_a)
                except Exception:
                    out_a = out.add_stream("aac", rate=in_a.rate or 32000)

            step = 1.0 / target_fps
            next_out_idx = 0
            last_frame = None
            last_t = 0.0
            first_pts_sec = None

            demux_streams = [in_v] + ([in_a] if (in_a is not None and out_a is not None) else [])
            for packet in inp.demux(demux_streams):
                if packet.dts is None:
                    continue
                if packet.stream.type == "audio" and out_a is not None:
                    if hasattr(out_a, "codec_context") and in_a.codec_context.name == out_a.codec_context.name:
                        packet.stream = out_a
                        out.mux(packet)
                    else:
                        for af in packet.decode():
                            af.pts = None
                            for op in out_a.encode(af):
                                out.mux(op)
                elif packet.stream.type == "video":
                    for vf in packet.decode():
                        tb = float(vf.time_base) if vf.time_base else (1.0 / in_fps)
                        cur_t = float(vf.pts * tb) if vf.pts is not None else last_t
                        if first_pts_sec is None:
                            first_pts_sec = cur_t
                        rel_t = max(0.0, cur_t - first_pts_sec)

                        if last_frame is not None:
                            while next_out_idx * step < rel_t - 1e-6:
                                cloned = av.VideoFrame.from_ndarray(last_frame.to_ndarray(format="rgb24"), format="rgb24")
                                cloned.pts = next_out_idx
                                cloned.time_base = Fraction(1, target_fps)
                                for op in out_v.encode(cloned):
                                    out.mux(op)
                                next_out_idx += 1

                        if abs(rel_t - next_out_idx * step) <= step * 0.5 + 1e-6 or next_out_idx == 0:
                            out_f = av.VideoFrame.from_ndarray(vf.to_ndarray(format="rgb24"), format="rgb24")
                            out_f.pts = next_out_idx
                            out_f.time_base = Fraction(1, target_fps)
                            for op in out_v.encode(out_f):
                                out.mux(op)
                            next_out_idx += 1

                        last_frame = vf
                        last_t = rel_t

            # Flush encoders
            for op in out_v.encode(None):
                out.mux(op)
            if out_a is not None and (not hasattr(in_a, "codec_context") or in_a.codec_context.name != out_a.codec_context.name):
                for op in out_a.encode(None):
                    out.mux(op)

    os.replace(tmp_path, src_path)
    return src_path


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: resampleVideo.py <video_path> <target_fps>", file=sys.stderr)
        sys.exit(2)
    out = resample_video(sys.argv[1], int(sys.argv[2]))
    print(f"OK:{out}")
