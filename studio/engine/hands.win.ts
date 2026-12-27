/** The Windows half of the hands: one hidden Windows PowerShell that stays open, with this C# in it. It speaks one line of JSON at a time over its own input and output.
 *  It knows nothing about what is allowed; that is decided in hands.ts. What it does guarantee by itself: a stop is heard while it works, it lets go of every key and button, and it ends when the studio ends.
 *  Written for Windows PowerShell 5.1 and the C# 5 compiler that comes with every Windows, so there is nothing to install. ASCII only. */
export const CSHARP = String.raw`using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using Bag = System.Collections.Generic.Dictionary<string, object>;
using Clip = System.Windows.Forms.Clipboard;

namespace Crumb {
/// A sentence the owner can read, with a short code the studio can act on.
public class Plain : Exception { public readonly string Code; public Plain(string text, string code) : base(text) { Code = code; } }

public static class Hands {
  // ------------------------------------------------------------ what Windows offers
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RC { public int L; public int T; public int R; public int B; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSE { public int dx; public int dy; public uint data; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYB { public ushort vk; public ushort scan; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct EITHER { [FieldOffset(0)] public MOUSE m; [FieldOffset(0)] public KEYB k; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public EITHER u; }
  [StructLayout(LayoutKind.Sequential)] public struct MHOOK { public PT pt; public uint data; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KHOOK { public uint vk; public uint scan; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr w; public IntPtr l; public uint time; public PT pt; }
  delegate IntPtr HookProc(int code, IntPtr w, IntPtr l);
  delegate bool WinProc(IntPtr h, IntPtr l);
  delegate bool ScreenProc(IntPtr mon, IntPtr dc, IntPtr rect, IntPtr l);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] l, int size);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int k);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint kind);
  [DllImport("user32.dll", SetLastError = true)] static extern IntPtr SetWindowsHookEx(int kind, HookProc f, IntPtr mod, uint thread);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int code, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint thread, uint msg, IntPtr w, IntPtr l);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] static extern bool EnumWindows(WinProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, ScreenProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int how);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetLastActivePopup(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint kind);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint kind);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int max);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int k);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RC r);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll", SetLastError = true)] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int k, StringBuilder s, int size, out int need);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll", SetLastError = true)] static extern bool BitBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int sx, int sy, uint op);
  [DllImport("gdi32.dll", SetLastError = true)] static extern bool StretchBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int sx, int sy, int sw, int sh, uint op);
  [DllImport("gdi32.dll")] static extern int SetStretchBltMode(IntPtr dc, int mode);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int k, out int v, int size);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmGetWindowRect(IntPtr h, int k, out RC v, int size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool QueryFullProcessImageName(IntPtr h, uint flags, StringBuilder s, ref uint size);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr h, uint access, out IntPtr token);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool GetTokenInformation(IntPtr token, int k, out int v, int size, out int need);

  // ------------------------------------------------------------ the line to the studio
  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 };
  static StreamWriter mouth; static readonly object talking = new object();
  static readonly Queue<Bag> todo = new Queue<Bag>(); static readonly AutoResetEvent more = new AutoResetEvent(false);
  static void Say(object o) { string s = json.Serialize(o); lock (talking) { try { mouth.Write(s + "\n"); mouth.Flush(); } catch { End(); } } }
  /// Ends for certain, even when some other program is still holding one of our questions.
  static void End() { Thread k = new Thread(delegate () { Thread.Sleep(600); try { Process.GetCurrentProcess().Kill(); } catch { } }); k.IsBackground = true; k.Start(); Environment.Exit(0); }
  static object G(Bag a, string k) { object v; return a != null && a.TryGetValue(k, out v) ? v : null; }
  static string S(Bag a, string k) { object v = G(a, k); return v == null ? null : Convert.ToString(v, CultureInfo.InvariantCulture); }
  static int I(object v, int d) { if (v == null) return d; try { return (int)Math.Round(Convert.ToDouble(v, CultureInfo.InvariantCulture)); } catch { return d; } }
  static int N(Bag a, string k, int d) { return I(G(a, k), d); }
  static bool Is(Bag a, string k) { object v = G(a, k); return v is bool && (bool)v; }
  static IntPtr H(Bag a, string k) { object v = G(a, k); return v == null ? IntPtr.Zero : new IntPtr(Convert.ToInt64(v, CultureInfo.InvariantCulture)); }
  static List<string> Many(Bag a, string k) { List<string> l = new List<string>(); object[] v = G(a, k) as object[]; if (v != null) foreach (object o in v) if (o != null) l.Add(Convert.ToString(o, CultureInfo.InvariantCulture)); return l; }
  static string Cut(string s, int n) { if (s == null) return ""; return s.Length <= n ? s : s.Substring(0, n) + "..."; }

  // ------------------------------------------------------------ stopping: from the studio, from the mouse, from the Escape key
  static readonly IntPtr Mark = new IntPtr(0x43725562);                // our own presses carry this, so they are never mistaken for the owner's
  static readonly Stopwatch clock = Stopwatch.StartNew();
  static readonly object hand = new object(); static readonly List<ushort> keysDown = new List<ushort>(); static readonly List<int> buttonsDown = new List<int>();
  static volatile int halted = 1; static int stops = 0; static string reason = "off"; static readonly AutoResetEvent trip = new AutoResetEvent(false);
  static volatile bool armed = false; static volatile bool escOn = false; static volatile bool countSent = false; static int firm = 160;
  static long lastHuman = -100000, winStart = -1000, lastEsc = -5000, typeStart = -5000; static int moved = 0, typed = 0;
  /// Called from the hooks, so it does no work itself: Windows drops a hook that takes long.
  static readonly object turn = new object();
  static void Trip(string why) { lock (turn) { if (halted != 0) return; halted = 1; stops++; reason = why; } trip.Set(); }
  static void Watchman() { Aware(); while (true) { trip.WaitOne(); armed = false; LetGo(); Bag b = new Bag(); b["ev"] = "stopped"; lock (turn) { b["why"] = reason; b["stops"] = stops; } Say(b); } }
  static void LetGo() {
    lock (hand) {
      foreach (ushort k in keysDown.ToArray()) { try { Send(One(k, true)); } catch { } } keysDown.Clear();
      foreach (int b in buttonsDown.ToArray()) { try { Send(Button(b, true)); } catch { } } buttonsDown.Clear();
    }
  }
  static void Check() { if (halted != 0) throw new Plain("Stopped.", "stopped"); }
  static void Nap(int ms) { long end = clock.ElapsedMilliseconds + ms; while (true) { Check(); long left = end - clock.ElapsedMilliseconds; if (left <= 0) return; Thread.Sleep((int)Math.Min(left, 12)); } }

  static HookProc onMouse, onKey; static uint hookThread = 0; static Thread hooks;
  static void Watch(bool on) {
    if (on && hooks == null) {
      ManualResetEvent up = new ManualResetEvent(false); string bad = null;
      hooks = new Thread(delegate () {
        Aware(); hookThread = GetCurrentThreadId(); onMouse = OnMouse; onKey = OnKey; IntPtr mod = GetModuleHandle(null);
        IntPtr a = SetWindowsHookEx(14, onMouse, mod, 0), b = SetWindowsHookEx(13, onKey, mod, 0); if (a == IntPtr.Zero || b == IntPtr.Zero) bad = "Windows did not let the studio watch for your Escape key and mouse, so the hands stay off.";
        up.Set(); MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { } if (a != IntPtr.Zero) UnhookWindowsHookEx(a); if (b != IntPtr.Zero) UnhookWindowsHookEx(b);
      }); hooks.IsBackground = true; hooks.Priority = ThreadPriority.Highest; hooks.Start(); up.WaitOne(5000); if (bad != null) { Watch(false); throw new Plain(bad, "hooks"); }
    } else if (!on && hooks != null) { PostThreadMessage(hookThread, 0x12, IntPtr.Zero, IntPtr.Zero); hooks.Join(1000); hooks = null; }
  }
  static IntPtr OnMouse(int code, IntPtr w, IntPtr l) {
    if (code >= 0) try {
      MHOOK h = (MHOOK)Marshal.PtrToStructure(l, typeof(MHOOK));
      if (h.extra != Mark && ((h.flags & 3) == 0 || countSent)) {
        long t = clock.ElapsedMilliseconds; int msg = w.ToInt32();
        if (msg == 0x200) { PT c; GetCursorPos(out c); int d = Math.Abs(h.pt.X - c.X) + Math.Abs(h.pt.Y - c.Y); if (t - winStart > 350) { winStart = t; moved = 0; } moved += d; if (moved > 6) lastHuman = t; if (armed && moved >= firm) Trip("mouse"); }
        else { lastHuman = t; if (armed && msg != 0x20A && msg != 0x20E && (msg == 0x201 || msg == 0x204 || msg == 0x207 || msg == 0x20B)) Trip("mouse"); }
      }
    } catch { }
    return CallNextHookEx(IntPtr.Zero, code, w, l);
  }
  static IntPtr OnKey(int code, IntPtr w, IntPtr l) {
    if (code >= 0) try {
      KHOOK h = (KHOOK)Marshal.PtrToStructure(l, typeof(KHOOK)); int msg = w.ToInt32();
      if (h.extra != Mark && (msg == 0x100 || msg == 0x104)) {
        long t = clock.ElapsedMilliseconds; lastHuman = t;
        if (h.vk == 0x1B) { if (t - lastEsc < 800 && (armed || escOn)) { lastEsc = -5000; Trip("escape"); } else lastEsc = t; }
        else if (armed && (h.vk < 0x10 || h.vk > 0x14) && (h.vk < 0xA0 || h.vk > 0xA5)) { if (t - typeStart > 1500) { typeStart = t; typed = 0; } if (++typed >= 4) Trip("keys"); }
      }
    } catch { }
    return CallNextHookEx(IntPtr.Zero, code, w, l);
  }

  // ------------------------------------------------------------ keys and mouse
  static void Send(INPUT i) { INPUT[] l = new INPUT[] { i }; if (SendInput(1, l, Marshal.SizeOf(typeof(INPUT))) != 1) throw new Plain("Windows did not let the hands act here. The program in front may be running as administrator, or the screen is locked.", "blocked"); }
  static bool Far(ushort vk) { return (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E || vk == 0x5B || vk == 0x5C || vk == 0x5D || vk == 0x6F || vk == 0x90 || vk == 0xA3 || vk == 0xA5; }
  static INPUT One(ushort vk, bool up) { INPUT i = new INPUT(); i.type = 1; i.u.k.vk = vk; i.u.k.scan = (ushort)MapVirtualKey(vk, 0); i.u.k.flags = (up ? 2u : 0u) | (Far(vk) ? 1u : 0u); i.u.k.extra = Mark; return i; }
  static INPUT Letter(char c, bool up) { INPUT i = new INPUT(); i.type = 1; i.u.k.vk = 0; i.u.k.scan = c; i.u.k.flags = 4u | (up ? 2u : 0u); i.u.k.extra = Mark; return i; }
  static INPUT Button(int b, bool up) { INPUT i = new INPUT(); i.type = 0; i.u.m.flags = b == 1 ? (up ? 0x10u : 0x8u) : b == 2 ? (up ? 0x40u : 0x20u) : (up ? 0x4u : 0x2u); i.u.m.extra = Mark; return i; }
  static void Key(ushort vk, bool up) { lock (hand) { if (up) { Send(One(vk, true)); keysDown.Remove(vk); } else { Check(); Send(One(vk, false)); if (!keysDown.Contains(vk)) keysDown.Add(vk); } } }
  static void Mouse(int b, bool up) { lock (hand) { if (up) { Send(Button(b, true)); buttonsDown.Remove(b); } else { Check(); Send(Button(b, false)); if (!buttonsDown.Contains(b)) buttonsDown.Add(b); } } }
  static void MoveTo(int x, int y) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = Math.Max(1, GetSystemMetrics(78)), vh = Math.Max(1, GetSystemMetrics(79)); x = Math.Max(vx, Math.Min(vx + vw - 1, x)); y = Math.Max(vy, Math.Min(vy + vh - 1, y));
    INPUT i = new INPUT(); i.type = 0; i.u.m.dx = (int)(((long)(x - vx) * 65536 + vw - 1) / vw); i.u.m.dy = (int)(((long)(y - vy) * 65536 + vh - 1) / vh); i.u.m.flags = 0x1u | 0x8000u | 0x4000u; i.u.m.extra = Mark; lock (hand) { Check(); Send(i); }
  }
  /// The pointer travels, so that programs notice it arriving and the owner can follow it.
  static volatile bool easy = false; static readonly Random luck = new Random();
  static void Glide(int x, int y) {
    PT c; GetCursorPos(out c); double dx = x - c.X, dy = y - c.Y, far = Math.Sqrt(dx * dx + dy * dy); int n = far < 3 ? 1 : easy ? (int)Math.Max(12, Math.Min(64, 10 + 9 * Math.Log(far / 20 + 1, 2))) : (int)Math.Min(18, 5 + far / 70);
    // the easy way bends a little, starts and stops softly, and takes longer the further it goes
    double bow = easy && far > 60 ? Math.Min(46, far * .07) * (luck.Next(2) == 0 ? -1 : 1) * (.6 + luck.NextDouble() * .4) : 0, px = far < 1 ? 0 : -dy / far, py = far < 1 ? 0 : dx / far;
    for (int i = 1; i <= n; i++) { double t = (double)i / n, e = easy ? t * t * t * (10 - 15 * t + 6 * t * t) : t * t * (3 - 2 * t), b = bow * 4 * e * (1 - e); MoveTo((int)Math.Round(c.X + dx * e + px * b), (int)Math.Round(c.Y + dy * e + py * b)); if (i < n) Nap(easy ? 11 : 9); }
    Nap(12); GetCursorPos(out c); if (Math.Abs(c.X - x) + Math.Abs(c.Y - y) > 1) { Check(); SetCursorPos(x, y); Nap(12); }
  }
  static readonly Dictionary<string, ushort> names = MakeNames();
  static Dictionary<string, ushort> MakeNames() {
    Dictionary<string, ushort> d = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase); string[] p = ("ctrl 17,control 17,shift 16,alt 18,win 91,windows 91,meta 91,cmd 91,enter 13,return 13,tab 9,esc 27,escape 27,space 32,backspace 8,delete 46,del 46,insert 45,ins 45,home 36,end 35,pageup 33,pgup 33,pagedown 34,pgdn 34,left 37,up 38,right 39,down 40,capslock 20,printscreen 44,pause 19,menu 93,"
      + "plus 187,equals 187,= 187,minus 189,- 189,comma 188,period 190,. 190,slash 191,/ 191,semicolon 186,; 186,quote 222,' 222,backquote 192,[ 219,] 221,backslash 220,num0 96,num1 97,num2 98,num3 99,num4 100,num5 101,num6 102,num7 103,num8 104,num9 105,nummultiply 106,numadd 107,numsubtract 109,numdecimal 110,numdivide 111").Split(',');
    foreach (string s in p) { int i = s.LastIndexOf(' '); d[s.Substring(0, i)] = ushort.Parse(s.Substring(i + 1), CultureInfo.InvariantCulture); }
    for (char c = 'a'; c <= 'z'; c++) d[c.ToString()] = (ushort)(c - 32); for (char c = '0'; c <= '9'; c++) d[c.ToString()] = c; for (int i = 1; i <= 24; i++) d["f" + i.ToString(CultureInfo.InvariantCulture)] = (ushort)(111 + i); return d;
  }
  static ushort Vk(string k) { ushort v; if (names.TryGetValue(k.Trim(), out v)) return v; throw new Plain("There is no key called \"" + Cut(k, 20) + "\".", "key"); }
  static void Chord(List<string> keys, int times, int hold) {
    List<ushort> l = new List<ushort>(); foreach (string k in keys) l.Add(Vk(k)); if (l.Count == 0) throw new Plain("No key was named.", "key");
    for (int n = 0; n < times; n++) { try { for (int i = 0; i < l.Count; i++) { Key(l[i], false); Nap(i < l.Count - 1 ? 18 : Math.Max(24, hold)); } } finally { for (int i = l.Count - 1; i >= 0; i--) { try { Key(l[i], true); } catch (Plain) { } } } if (n < times - 1) Nap(40); }
  }

  // ------------------------------------------------------------ windows
  static bool elevated = false; static readonly Dictionary<uint, Bag> procs = new Dictionary<uint, Bag>();
  static bool Aware() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); return true; } catch { return false; } }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  static Bag Proc(uint pid) {
    Bag b; lock (procs) { if (procs.TryGetValue(pid, out b)) return b; if (procs.Count > 300) procs.Clear(); }
    b = new Bag(); string path = ""; bool high = false; IntPtr h = OpenProcess(0x1000, false, pid);
    if (h == IntPtr.Zero) high = true;
    else { try { StringBuilder s = new StringBuilder(1024); uint n = 1024; if (QueryFullProcessImageName(h, 0, s, ref n)) path = s.ToString(); IntPtr t; if (OpenProcessToken(h, 8, out t)) { int v, need; if (GetTokenInformation(t, 20, out v, 4, out need)) high = v != 0; CloseHandle(t); } else high = true; } finally { CloseHandle(h); } }
    b["path"] = path; b["app"] = path.Length > 0 ? Path.GetFileNameWithoutExtension(path).ToLowerInvariant() : ""; b["high"] = high && !elevated; lock (procs) procs[pid] = b; return b;
  }
  static string Text(IntPtr h) { StringBuilder s = new StringBuilder(512); GetWindowText(h, s, 512); return s.ToString(); }
  static string Cls(IntPtr h) { StringBuilder s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  static Rectangle Bounds(IntPtr h) { RC r; try { if (DwmGetWindowRect(h, 9, out r, Marshal.SizeOf(typeof(RC))) == 0 && r.R > r.L) return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); } catch { } if (!GetWindowRect(h, out r)) return Rectangle.Empty; return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); }
  static uint Pid(IntPtr h, string cls) { uint pid; GetWindowThreadProcessId(h, out pid); if (cls == "ApplicationFrameWindow") { IntPtr c = FindWindowEx(h, IntPtr.Zero, "Windows.UI.Core.CoreWindow", null); uint q; if (c != IntPtr.Zero && GetWindowThreadProcessId(c, out q) != 0 && q != 0) return q; } return pid; }
  static Bag Win(IntPtr h) {
    Bag b = new Bag(); if (h == IntPtr.Zero) return null; string cls = Cls(h); uint pid = Pid(h, cls); Bag p = Proc(pid); Rectangle r = Bounds(h);
    b["id"] = h.ToInt64(); b["title"] = Cut(Text(h), 200); b["cls"] = cls; b["pid"] = (long)pid; b["app"] = p["app"]; b["path"] = p["path"]; b["high"] = p["high"]; b["min"] = IsIconic(h); b["front"] = h == GetForegroundWindow(); b["owned"] = GetWindow(h, 4) != IntPtr.Zero;
    b["x"] = r.X; b["y"] = r.Y; b["w"] = r.Width; b["h"] = r.Height; return b;
  }
  static bool Shown(IntPtr h) {
    if (!IsWindowVisible(h)) return false; int v; try { if (DwmGetWindowAttribute(h, 14, out v, 4) == 0 && v != 0) return false; } catch { }
    string c = Cls(h); if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return false; RC r; if (!GetWindowRect(h, out r) || r.R - r.L < 24 || r.B - r.T < 24) return false;
    int ex = GetWindowLong(h, -20); if ((ex & 0x20) != 0 && (ex & 0x80000) != 0) return false; return Text(h).Length > 0 || GetWindow(h, 4) != IntPtr.Zero;
  }
  static List<IntPtr> Tops() { List<IntPtr> l = new List<IntPtr>(); EnumWindows(delegate (IntPtr h, IntPtr x) { try { if (Shown(h)) l.Add(h); } catch { } return true; }, IntPtr.Zero); return l; }
  static object Windows() { List<object> l = new List<object>(); foreach (IntPtr h in Tops()) { l.Add(Win(h)); if (l.Count >= 60) break; } return l; }
  static object Screens() {
    List<object> l = new List<object>(); EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate (IntPtr m, IntPtr dc, IntPtr p, IntPtr x) { RC r = (RC)Marshal.PtrToStructure(p, typeof(RC)); Bag b = new Bag(); b["x"] = r.L; b["y"] = r.T; b["w"] = r.R - r.L; b["h"] = r.B - r.T; b["main"] = r.L == 0 && r.T == 0; l.Add(b); return true; }, IntPtr.Zero); return l;
  }
  /// The lock screen and the "do you want to allow this app" question live on a desktop of their own, where nothing of ours can act.
  static void Awake() {
    IntPtr d = OpenInputDesktop(0, false, 1); bool ok = d != IntPtr.Zero; if (ok) { StringBuilder s = new StringBuilder(256); int need; if (GetUserObjectInformation(d, 2, s, 512, out need)) ok = s.ToString().Equals("Default", StringComparison.OrdinalIgnoreCase); CloseDesktop(d); }
    if (!ok) throw new Plain("The screen is locked, or Windows itself is asking for permission. That is for you to answer.", "locked");
  }
  static bool InFront(IntPtr h) { IntPtr f = GetForegroundWindow(); return f == h || (f != IntPtr.Zero && (GetAncestor(f, 3) == h || GetLastActivePopup(h) == f)); }
  static void Front(IntPtr h) {
    if (!IsWindow(h)) throw new Plain("That window is closed.", "gone"); if (IsIconic(h)) { ShowWindowAsync(h, 9); Nap(260); } if (InFront(h)) return;
    SetForegroundWindow(h); Nap(60); if (InFront(h)) return;
    uint a, me = GetCurrentThreadId(), other = GetWindowThreadProcessId(GetForegroundWindow(), out a); if (other != 0 && other != me && AttachThreadInput(me, other, true)) { try { BringWindowToTop(h); SetForegroundWindow(h); } finally { AttachThreadInput(me, other, false); } Nap(80); if (InFront(h)) return; }
    Key(18, false); try { SetForegroundWindow(h); } finally { Key(18, true); } Nap(120); if (InFront(h)) return;
    Reach(900, delegate () { AutomationElement.FromHandle(h).SetFocus(); return 0; }); Nap(120); if (!InFront(h)) throw new Plain("That window would not come to the front.", "front");
  }

  // ------------------------------------------------------------ what things are called: UI Automation
  delegate T Job<T>();
  /// A program that hangs must not hang the hands, so every question to another program has a time limit.
  static T Reach<T>(int ms, Job<T> f) {
    T got = default(T); Exception bad = null; Thread t = new Thread(delegate () { try { Aware(); got = f(); } catch (Exception e) { bad = e; } }); t.IsBackground = true; t.SetApartmentState(ApartmentState.MTA); t.Start();
    if (!t.Join(ms)) throw new Plain("That program is not answering.", "slow"); if (bad != null) { if (bad is Plain) throw bad; throw new Plain("That program does not say what it shows.", "blind"); } return got;
  }
  static CacheRequest Wants() {
    CacheRequest c = new CacheRequest(); c.AutomationElementMode = AutomationElementMode.Full; c.TreeScope = TreeScope.Element; c.TreeFilter = Automation.ControlViewCondition;
    foreach (AutomationProperty p in new AutomationProperty[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty, AutomationElement.IsOffscreenProperty, AutomationElement.IsEnabledProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.IsPasswordProperty, AutomationElement.AutomationIdProperty, AutomationElement.ProcessIdProperty, AutomationElement.HelpTextProperty, ValuePattern.ValueProperty, TogglePattern.ToggleStateProperty, SelectionItemPattern.IsSelectedProperty, ExpandCollapsePattern.ExpandCollapseStateProperty }) c.Add(p); return c;
  }
  static object Had(AutomationElement e, AutomationProperty p) { try { object v = e.GetCachedPropertyValue(p, true); return v == AutomationElement.NotSupported ? null : v; } catch { return null; } }
  static Bag Node(AutomationElement e) {
    Bag b = new Bag(); ControlType t = Had(e, AutomationElement.ControlTypeProperty) as ControlType; string role = t == null ? "custom" : t.ProgrammaticName; if (role.StartsWith("ControlType.", StringComparison.Ordinal)) role = role.Substring(12);
    bool pw = Had(e, AutomationElement.IsPasswordProperty) is bool && (bool)Had(e, AutomationElement.IsPasswordProperty); b["role"] = role.ToLowerInvariant(); b["name"] = Cut(Had(e, AutomationElement.NameProperty) as string, 240);
    if (pw) b["pw"] = true; else { string v = Had(e, ValuePattern.ValueProperty) as string; if (!string.IsNullOrEmpty(v)) b["value"] = Cut(v, 240); }
    string id = Had(e, AutomationElement.AutomationIdProperty) as string; if (!string.IsNullOrEmpty(id)) b["id"] = Cut(id, 60); string help = Had(e, AutomationElement.HelpTextProperty) as string; if (!string.IsNullOrEmpty(help)) b["help"] = Cut(help, 120);
    object o = Had(e, AutomationElement.IsEnabledProperty); if (o is bool && !(bool)o) b["off"] = true; o = Had(e, AutomationElement.HasKeyboardFocusProperty); if (o is bool && (bool)o) b["focus"] = true;
    o = Had(e, TogglePattern.ToggleStateProperty); if (o is ToggleState) b["on"] = (ToggleState)o == ToggleState.On; else { o = Had(e, SelectionItemPattern.IsSelectedProperty); if (o is bool && (bool)o) b["on"] = true; } o = Had(e, ExpandCollapsePattern.ExpandCollapseStateProperty); if (o is ExpandCollapseState && (ExpandCollapseState)o != ExpandCollapseState.LeafNode) b["open"] = (ExpandCollapseState)o != ExpandCollapseState.Collapsed;
    o = Had(e, AutomationElement.BoundingRectangleProperty); if (o is System.Windows.Rect) { System.Windows.Rect r = (System.Windows.Rect)o; if (!r.IsEmpty && !double.IsInfinity(r.X) && r.Width > 0 && r.Height > 0) { b["x"] = (int)r.X; b["y"] = (int)r.Y; b["w"] = (int)r.Width; b["h"] = (int)r.Height; } }
    o = Had(e, AutomationElement.ProcessIdProperty); if (o is int) b["pid"] = (long)(int)o; return b;
  }
  static List<object> Above(AutomationElement e, CacheRequest c) {
    List<object> up = new List<object>(); AutomationElement p = e; TreeWalker w = TreeWalker.ControlViewWalker; for (int i = 0; i < 14; i++) { try { p = w.GetParent(p, c); } catch { break; } if (p == null) break; Bag n = Node(p); if ((string)n["role"] == "pane" && (string)n["name"] == "Desktop 1") break; Bag s = new Bag(); s["role"] = n["role"]; s["name"] = n["name"]; if (n.ContainsKey("value") && ((string)n["role"] == "document" || (string)n["role"] == "edit")) s["value"] = n["value"]; up.Add(s); } return up;
  }
  static Bag About(AutomationElement raw) { CacheRequest c = Wants(); AutomationElement e = raw.GetUpdatedCache(c); Bag b = Node(e); b["up"] = Above(e, c); return b; }
  static object At(int x, int y) {
    PT p = new PT(); p.X = x; p.Y = y; IntPtr h = WindowFromPoint(p), top = h == IntPtr.Zero ? IntPtr.Zero : GetAncestor(h, 2); Bag b = new Bag(); b["win"] = Win(top == IntPtr.Zero ? h : top);
    try { b["el"] = Reach(1400, delegate () { return About(AutomationElement.FromPoint(new System.Windows.Point(x, y))); }); } catch (Plain e) { b["el"] = null; b["blind"] = e.Code; } return b;
  }
  static object Focus() {
    Bag b = new Bag(); IntPtr f = GetForegroundWindow(); b["win"] = Win(f); try { b["el"] = Reach(1400, delegate () { return About(AutomationElement.FocusedElement); }); } catch (Plain e) { b["el"] = null; b["blind"] = e.Code; } return b;
  }
  /// Whether a password is being asked for anywhere in this window. null when the program would not say in time.
  static object Secret(IntPtr h) {
    try { return Reach(1200, delegate () { AutomationElement e = AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.IsPasswordProperty, true), new PropertyCondition(AutomationElement.IsOffscreenProperty, false))); return e != null; }); } catch (Plain) { return null; }
  }
  static object Outline(IntPtr h, int max, int ms) {
    List<object> l = new List<object>(); bool[] cut = new bool[1]; Stopwatch t = Stopwatch.StartNew(); Rectangle all = Bounds(h); Bag b = new Bag(); b["win"] = Win(h);
    try { Reach(ms + 1500, delegate () { Walk(AutomationElement.FromHandle(h), 0, l, max, ms, t, Wants(), all, cut); return 0; }); } catch (Plain e) { b["blind"] = e.Code; cut[0] = true; }
    lock (l) { b["nodes"] = l.ToArray(); } if (cut[0]) b["cut"] = true; return b;
  }
  static void Walk(AutomationElement e, int depth, List<object> l, int max, int ms, Stopwatch t, CacheRequest c, Rectangle all, bool[] cut) {
    if (depth > 40) return; AutomationElementCollection kids; using (c.Activate()) kids = e.FindAll(TreeScope.Children, Automation.ControlViewCondition);
    foreach (AutomationElement k in kids) {
      if (l.Count >= max || t.ElapsedMilliseconds > ms) { cut[0] = true; return; } Bag n; try { n = Node(k); } catch { continue; } object off = Had(k, AutomationElement.IsOffscreenProperty); bool has = n.ContainsKey("x"); if (off is bool && (bool)off) continue; string role = (string)n["role"]; if (role == "scrollbar" || role == "titlebar" || role == "thumb") continue;
      if (has && !all.IsEmpty && !all.IntersectsWith(new Rectangle((int)n["x"], (int)n["y"], (int)n["w"], (int)n["h"]))) continue; n["d"] = depth; lock (l) l.Add(n); try { Walk(k, depth + 1, l, max, ms, t, c, all, cut); } catch (ElementNotAvailableException) { } catch (COMException) { } catch (InvalidOperationException) { }
    }
  }

  // ------------------------------------------------------------ pictures
  static Rectangle Rect(Bag a) { object[] v = G(a, "rect") as object[]; if (v == null || v.Length < 4) { IntPtr h = H(a, "win"); if (h != IntPtr.Zero) return Fit(Bounds(h)); return new Rectangle(GetSystemMetrics(76), GetSystemMetrics(77), GetSystemMetrics(78), GetSystemMetrics(79)); } return Fit(new Rectangle(I(v[0], 0), I(v[1], 0), I(v[2], 1), I(v[3], 1))); }
  static Rectangle Fit(Rectangle r) { Rectangle q = Rectangle.Intersect(r, new Rectangle(GetSystemMetrics(76), GetSystemMetrics(77), GetSystemMetrics(78), GetSystemMetrics(79))); if (q.Width < 1 || q.Height < 1) throw new Plain("That part is not on any screen.", "off"); return q; }
  static object Shot(Bag a) {
    Awake(); Rectangle r = Rect(a); int want = Math.Max(80, Math.Min(2400, N(a, "width", 1280))); double k = Math.Min(1.0, (double)want / r.Width); int w = Math.Max(1, (int)Math.Round(r.Width * k)), h = Math.Max(1, (int)Math.Round(r.Height * k)); List<string> hide = Many(a, "hide");
    using (Bitmap full = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb)) {
      using (Graphics g = Graphics.FromImage(full)) { IntPtr to = g.GetHdc(), from = GetDC(IntPtr.Zero); bool ok; try { ok = BitBlt(to, 0, 0, r.Width, r.Height, from, r.X, r.Y, 0x00CC0020); } finally { ReleaseDC(IntPtr.Zero, from); g.ReleaseHdc(to); } if (!ok) throw new Plain("Windows did not give a picture of the screen.", "picture"); if (hide.Count > 0) Cover(g, r, hide); }
      using (Bitmap small = new Bitmap(w, h, PixelFormat.Format24bppRgb)) {
        using (Graphics g = Graphics.FromImage(small)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; using (ImageAttributes ia = new ImageAttributes()) { ia.SetWrapMode(WrapMode.TileFlipXY); g.DrawImage(full, new Rectangle(0, 0, w, h), 0, 0, r.Width, r.Height, GraphicsUnit.Pixel, ia); } }
        using (MemoryStream m = new MemoryStream()) using (EncoderParameters ep = new EncoderParameters(1)) { ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)Math.Max(20, Math.Min(95, N(a, "quality", 72)))); small.Save(m, Jpeg(), ep); Bag b = new Bag(); b["data"] = Convert.ToBase64String(m.ToArray()); b["w"] = w; b["h"] = h; b["x"] = r.X; b["y"] = r.Y; b["rw"] = r.Width; b["rh"] = r.Height; return b; }
      }
    }
  }
  static ImageCodecInfo Jpeg() { foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) if (c.FormatID == ImageFormat.Jpeg.Guid) return c; throw new Plain("Windows has no JPEG here.", "picture"); }
  /// Programs the owner keeps private are painted over, as far as they can be seen.
  static void Cover(Graphics g, Rectangle r, List<string> hide) {
    List<Rectangle> over = new List<Rectangle>(); using (SolidBrush ink = new SolidBrush(Color.FromArgb(60, 44, 34))) foreach (IntPtr h in Tops()) {
      if (IsIconic(h)) continue; Rectangle b = Bounds(h); string app = (string)Proc(Pid(h, Cls(h)))["app"]; bool hit = false; foreach (string s in hide) if (s.Length > 0 && app == s) hit = true;
      if (hit) using (Region z = new Region(new Rectangle(b.X - r.X, b.Y - r.Y, b.Width, b.Height))) { foreach (Rectangle o in over) z.Exclude(new Rectangle(o.X - r.X, o.Y - r.Y, o.Width, o.Height)); g.FillRegion(ink, z); } over.Add(b);
    }
  }
  const int TW = 160, TH = 100; static byte[] last; static Rectangle lastRect;
  static byte[] Thumb(Rectangle r) {
    using (Bitmap t = new Bitmap(TW, TH, PixelFormat.Format24bppRgb)) {
      using (Graphics g = Graphics.FromImage(t)) { IntPtr to = g.GetHdc(), from = GetDC(IntPtr.Zero); try { SetStretchBltMode(to, 4); StretchBlt(to, 0, 0, TW, TH, from, r.X, r.Y, r.Width, r.Height, 0x00CC0020); } finally { ReleaseDC(IntPtr.Zero, from); g.ReleaseHdc(to); } }
      BitmapData d = t.LockBits(new Rectangle(0, 0, TW, TH), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb); try { byte[] row = new byte[d.Stride], o = new byte[TW * TH]; for (int y = 0; y < TH; y++) { Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), row, 0, d.Stride); for (int x = 0; x < TW; x++) o[y * TW + x] = (byte)((row[x * 3] * 29 + row[x * 3 + 1] * 150 + row[x * 3 + 2] * 77) >> 8); } return o; } finally { t.UnlockBits(d); }
    }
  }
  static int[] Differ(byte[] a, byte[] b) { int l = TW, t = TH, r = -1, m = -1, n = 0; for (int i = 0; i < a.Length; i++) if (Math.Abs(a[i] - b[i]) > 12) { int x = i % TW, y = i / TW; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > m) m = y; n++; } return n < 3 ? null : new int[] { l, t, r, m, n }; }
  /// Waits until the picture stops changing, and says which part is different from the time before.
  static object Settle(Bag a) {
    Rectangle r = Rect(a); int max = Math.Min(20000, N(a, "ms", 1500)), quiet = N(a, "quiet", 220); Stopwatch t = Stopwatch.StartNew(); byte[] was = Thumb(r); long still = 0;
    while (t.ElapsedMilliseconds < max && still < quiet) { long s = t.ElapsedMilliseconds; Nap(70); byte[] now = Thumb(r); if (Differ(was, now) == null) still += t.ElapsedMilliseconds - s; else still = 0; was = now; }
    Bag b = new Bag(); b["ms"] = (int)t.ElapsedMilliseconds; b["still"] = still >= quiet; if (last != null && lastRect == r) { int[] d = Differ(last, was); b["changed"] = d == null ? 0 : Math.Max(1, d[4] * 100 / (TW * TH)); if (d != null) b["rect"] = new int[] { r.X + d[0] * r.Width / TW, r.Y + d[1] * r.Height / TH, (d[2] - d[0] + 1) * r.Width / TW + 1, (d[3] - d[1] + 1) * r.Height / TH + 1 }; } last = was; lastRect = r; return b;
  }

  // ------------------------------------------------------------ doing
  /// The last look before a press: is this still the thing that was judged, and shown to the owner?
  static void Same(Bag want, Bag now) {
    if (want == null) return; Bag we = G(want, "el") as Bag, wn = G(now, "el") as Bag, ww = G(want, "win") as Bag, nw = G(now, "win") as Bag;
    if (ww != null && (nw == null || S(ww, "id") != S(nw, "id"))) throw new Plain("Another window is there now.", "changed"); if (we == null) { if (wn != null && S(wn, "name") != "") throw new Plain("Something else is there now.", "changed"); return; }
    if (wn == null || S(we, "name") != S(wn, "name") || S(we, "role") != S(wn, "role") || Is(wn, "pw") != Is(we, "pw")) throw new Plain("Something else is there now.", "changed");
  }
  static object Click(Bag a) {
    Awake(); int x = N(a, "x", 0), y = N(a, "y", 0), n = Math.Max(1, Math.Min(3, N(a, "count", 1))); string s = S(a, "button"); int b = s == "right" ? 1 : s == "middle" ? 2 : 0; List<ushort> mods = new List<ushort>(); foreach (string k in Many(a, "with")) mods.Add(Vk(k));
    Glide(x, y); Same(G(a, "expect") as Bag, At(x, y) as Bag); try { foreach (ushort k in mods) { Key(k, false); Nap(20); } for (int i = 0; i < n; i++) { Mouse(b, false); try { Nap(Math.Max(28, N(a, "ms", 0))); } finally { try { Mouse(b, true); } catch (Plain) { } } if (i < n - 1) Nap(60); } } finally { for (int i = mods.Count - 1; i >= 0; i--) { try { Key(mods[i], true); } catch (Plain) { } } } return true;
  }
  static object Drag(Bag a) {
    Awake(); int x = N(a, "x", 0), y = N(a, "y", 0), tx = N(a, "tx", 0), ty = N(a, "ty", 0); string s = S(a, "button"); int b = s == "right" ? 1 : s == "middle" ? 2 : 0; Glide(x, y); Same(G(a, "expect") as Bag, At(x, y) as Bag); double far = Math.Sqrt((double)(tx - x) * (tx - x) + (double)(ty - y) * (ty - y)); int n = (int)Math.Max(12, Math.Min(60, far / 14));
    Mouse(b, false); try { Nap(120); for (int i = 1; i <= n; i++) { double t = (double)i / n, e = easy ? t * t * (3 - 2 * t) : t; MoveTo((int)Math.Round(x + (tx - x) * e), (int)Math.Round(y + (ty - y) * e)); Nap(easy ? 15 : 12); } Nap(160); } finally { try { Mouse(b, true); } catch (Plain) { } } return true;
  }
  static object Scroll(Bag a) { Awake(); Glide(N(a, "x", 0), N(a, "y", 0)); int by = Math.Max(-60, Math.Min(60, N(a, "by", 3))), n = Math.Abs(by); bool side = Is(a, "side"); for (int i = 0; i < n; i++) { INPUT q = new INPUT(); q.type = 0; q.u.m.flags = side ? 0x1000u : 0x800u; q.u.m.data = unchecked((uint)((by > 0) == side ? 120 : -120)); q.u.m.extra = Mark; lock (hand) { Check(); Send(q); } Nap(26); } return true; }
  static object Type(Bag a) {
    Awake(); string t = (S(a, "text") ?? "").Replace("\r\n", "\n").Replace('\r', '\n'); Same(G(a, "expect") as Bag, Focus() as Bag); IntPtr f = GetForegroundWindow(); int n = 0, beat = easy && t.Length > 0 && t.Length <= 260 ? Math.Min(52, 7000 / t.Length) : 0;
    foreach (char c in t) {
      if (GetForegroundWindow() != f) throw new Plain("Another window came to the front, so it stopped after " + n + " letters.", "moved");
      if (c == '\n' || c == '\t') { ushort k = c == '\n' ? (ushort)13 : (ushort)9; Key(k, false); Nap(14); Key(k, true); Nap(30); if (c == '\t') { Bag now = Focus() as Bag; Bag el = G(now, "el") as Bag; if (Is(el, "pw")) throw new Plain("The next field is for a password, so it stopped there.", "password"); } }
      else { lock (hand) { Check(); Send(Letter(c, false)); Send(Letter(c, true)); } Nap(beat > 0 ? (int)(beat * (.55 + luck.NextDouble() * .8) + (c == ' ' || c == ',' || c == '.' ? beat * .7 : 0)) : n % 16 == 15 ? 12 : 3); } n++;
    } return n;
  }
  static object Keep() {
    try { System.Windows.Forms.IDataObject d = Clip.GetDataObject(); if (d == null) return null; System.Windows.Forms.DataObject o = new System.Windows.Forms.DataObject(); int n = 0; foreach (string f in d.GetFormats(false)) { if (f == "EnhancedMetafile" || f == "MetaFilePict") continue; try { object v = d.GetData(f, false); if (v != null) { o.SetData(f, false, v); n++; } } catch { } } return n > 0 ? o : null; } catch { return null; }
  }
  /// Kept out of the clipboard history and away from other computers.
  static void Private(System.Windows.Forms.DataObject o) { o.SetData("ExcludeClipboardContentFromMonitorProcessing", false, new MemoryStream(new byte[] { 0, 0, 0, 0 })); o.SetData("CanIncludeInClipboardHistory", false, new MemoryStream(new byte[] { 0, 0, 0, 0 })); o.SetData("CanUploadToCloudClipboard", false, new MemoryStream(new byte[] { 0, 0, 0, 0 })); }
  static object Paste(Bag a) {
    Awake(); string t = (S(a, "text") ?? "").Replace("\r\n", "\n").Replace("\n", "\r\n"); if (t.Length == 0) return 0; Same(G(a, "expect") as Bag, Focus() as Bag); System.Windows.Forms.DataObject old = Keep() as System.Windows.Forms.DataObject;
    try { System.Windows.Forms.DataObject o = new System.Windows.Forms.DataObject(); o.SetText(t, System.Windows.Forms.TextDataFormat.UnicodeText); Private(o); try { Clip.SetDataObject(o, true, 8, 60); } catch (Exception) { throw new Plain("Another program is holding the clipboard. Try again.", "clipboard"); } Nap(40); List<string> k = new List<string>(); k.Add("ctrl"); k.Add("v"); Chord(k, 1, 30); Nap(Math.Min(2500, 450 + t.Length / 20)); }
    finally { try { if (old != null) { Private(old); Clip.SetDataObject(old, true, 8, 60); } else Clip.Clear(); } catch { } } return t.Length;
  }
  static List<object> apps; static long appsAt = -1000000;
  static object Ask(object o, string name, BindingFlags how, params object[] a) { return o.GetType().InvokeMember(name, how, null, o, a, CultureInfo.InvariantCulture); }
  /// Everything in the Start menu, by the name the owner knows it by.
  static object Apps() {
    if (apps != null && clock.ElapsedMilliseconds - appsAt < 300000) return apps; List<object> l = new List<object>(); object sh = Activator.CreateInstance(System.Type.GetTypeFromProgID("Shell.Application")); object dir = Ask(sh, "NameSpace", BindingFlags.InvokeMethod, "shell:AppsFolder"); if (dir == null) return l; object items = Ask(dir, "Items", BindingFlags.InvokeMethod); int n = Convert.ToInt32(Ask(items, "Count", BindingFlags.GetProperty), CultureInfo.InvariantCulture);
    for (int i = 0; i < n && i < 900; i++) { try { object it = Ask(items, "Item", BindingFlags.InvokeMethod, i); Bag b = new Bag(); b["name"] = Convert.ToString(Ask(it, "Name", BindingFlags.GetProperty), CultureInfo.InvariantCulture); b["id"] = Convert.ToString(Ask(it, "Path", BindingFlags.GetProperty), CultureInfo.InvariantCulture); l.Add(b); } catch { } } apps = l; appsAt = clock.ElapsedMilliseconds; return l;
  }
  static object Open(Bag a) {
    Awake(); Check(); string app = S(a, "app"), to = S(a, "target"); ProcessStartInfo p = app != null ? new ProcessStartInfo("explorer.exe", "\"shell:AppsFolder\\" + app.Replace("\"", "") + "\"") : new ProcessStartInfo(to); p.UseShellExecute = true; if (app == null) { try { string d = Path.GetDirectoryName(to); if (!string.IsNullOrEmpty(d) && Directory.Exists(d)) p.WorkingDirectory = d; } catch { } }
    try { using (Process x = Process.Start(p)) { } } catch (Win32Exception e) { throw new Plain(e.NativeErrorCode == 1155 ? "No program on this computer opens that kind of file." : e.NativeErrorCode == 1223 ? "Windows asked you for permission and the answer was no." : e.NativeErrorCode == 2 || e.NativeErrorCode == 3 ? "That could not be found." : "Windows could not open it: " + e.Message, "open"); } return true;
  }

  // ------------------------------------------------------------ one request at a time
  static readonly HashSet<string> acts = new HashSet<string>(new string[] { "front", "move", "click", "drag", "scroll", "type", "paste", "keys", "open", "settle", "nap" });
  static object Do(string op, Bag a) {
    if (acts.Contains(op)) { Check(); if (!armed) throw new Plain("The hands are resting.", "rest"); }
    switch (op) {
      case "hello": { Bag b = new Bag(); b["screens"] = Screens(); b["elevated"] = elevated; b["windows"] = Environment.OSVersion.Version.ToString(); b["stops"] = stops; return b; }
      case "watch": Watch(Is(a, "on")); escOn = Is(a, "on") && Is(a, "esc"); if (!Is(a, "on")) armed = false; return true;
      // A stop that is still on its way to the studio must not be undone by the next start, so both count the stops.
      case "arm": Watch(true); easy = Is(a, "easy"); firm = Math.Max(20, N(a, "firm", 160)); countSent = Is(a, "sent"); winStart = -1000; moved = 0; typed = 0; typeStart = -5000; lock (turn) { if (N(a, "stops", -1) != stops) throw new Plain("Stopped.", "stopped"); halted = 0; escOn = true; armed = true; } return true;
      case "rest": armed = false; escOn = !(G(a, "esc") is bool) || Is(a, "esc"); return true;
      case "human": return (int)Math.Min(1000000, clock.ElapsedMilliseconds - lastHuman);
      case "windows": return Windows(); case "screens": return Screens(); case "at": return At(N(a, "x", 0), N(a, "y", 0)); case "focus": return Focus(); case "secret": return Secret(H(a, "win")); case "outline": return Outline(H(a, "win"), Math.Min(1200, N(a, "max", 420)), Math.Min(8000, N(a, "ms", 2500)));
      case "awake": Awake(); return true; case "front": Awake(); Front(H(a, "win")); return true; case "move": Awake(); Glide(N(a, "x", 0), N(a, "y", 0)); return true; case "click": return Click(a); case "drag": return Drag(a); case "scroll": return Scroll(a); case "type": return Type(a); case "paste": return Paste(a);
      case "keys": Awake(); Same(G(a, "expect") as Bag, Focus() as Bag); Chord(Many(a, "keys"), Math.Max(1, Math.Min(50, N(a, "times", 1))), Math.Min(10000, N(a, "ms", 0))); return true;
      case "shot": return Shot(a); case "settle": return Settle(a); case "nap": Nap(Math.Min(60000, N(a, "ms", 100))); return true; case "apps": return Apps(); case "open": return Open(a);
      case "where": { PT p; GetCursorPos(out p); return new int[] { p.X, p.Y }; } case "clip": try { return Clip.ContainsText() ? Clip.GetText() : null; } catch { return null; }
    } throw new Plain("The hands do not know \"" + op + "\".", "odd");
  }
  static void Listen(object stream) {
    using (StreamReader r = new StreamReader((Stream)stream, new UTF8Encoding(false))) while (true) {
      string s = null; try { s = r.ReadLine(); } catch { } if (s == null) { armed = false; halted = 1; LetGo(); End(); return; } if (s.Trim().Length == 0) continue; Bag m; try { m = json.DeserializeObject(s) as Bag; } catch { continue; } if (m == null) continue;
      if (S(m, "op") == "stop") { string why = S(m, "why"); Trip(why ?? "asked"); LetGo(); Bag b = new Bag(); b["id"] = G(m, "id"); b["ok"] = true; Say(b); continue; }      // heard at once, whatever the other half is doing
      lock (todo) todo.Enqueue(m); more.Set();
    }
  }
  public static void Run() {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { } Aware(); mouth = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); mouth.AutoFlush = false; elevated = SelfHigh();
    Thread w = new Thread(Watchman); w.IsBackground = true; w.Start(); Thread l = new Thread(Listen); l.IsBackground = true; l.Start(Console.OpenStandardInput()); Bag hi = new Bag(); hi["ev"] = "ready"; Say(hi);
    while (true) {
      Bag m = null; lock (todo) if (todo.Count > 0) m = todo.Dequeue(); if (m == null) { more.WaitOne(500); continue; } Bag b = new Bag(); b["id"] = G(m, "id");
      try { b["ok"] = Do(S(m, "op") ?? "", G(m, "a") as Bag); } catch (Plain e) { b["err"] = e.Message; b["code"] = e.Code; } catch (Exception e) { b["err"] = "The hands slipped: " + Cut(e.Message, 200); b["code"] = "odd"; b["trace"] = Cut(e.ToString(), 900); } Say(b);
    }
  }
  static bool SelfHigh() { using (Process p = Process.GetCurrentProcess()) { Bag b = Proc((uint)p.Id); bool h = b["high"] is bool && (bool)b["high"]; lock (procs) procs.Clear(); return h; } }
}
}`;

/** Wrapped so that every way it can fail to start says which way it was. */
export const SCRIPT = `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { '{"ev":"fail","why":"policy"}'; exit 3 }
function Fail([string]$why, [string]$text) { $t = ($text -replace '[\\x00-\\x1f"\\\\]', ' '); if ($t.Length -gt 600) { $t = $t.Substring(0, 600) }; [Console]::Out.WriteLine('{"ev":"fail","why":"' + $why + '","text":"' + $t + '"}'); [Console]::Out.Flush(); exit 4 }
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing, System.Web.Extensions, UIAutomationClient, UIAutomationTypes, WindowsBase
  $refs = @([System.Windows.Forms.Clipboard], [System.Drawing.Bitmap], [System.Web.Script.Serialization.JavaScriptSerializer], [System.Windows.Automation.AutomationElement], [System.Windows.Automation.ControlType], [System.Windows.Rect], [System.Diagnostics.Process], [System.Linq.Enumerable]) | ForEach-Object { $_.Assembly.Location } | Select-Object -Unique
} catch { Fail 'parts' $_.Exception.Message }
$code = @'
${CSHARP}
'@
try { Add-Type -TypeDefinition $code -Language CSharp -ReferencedAssemblies $refs -IgnoreWarnings } catch { Fail 'compile' ($_.Exception.Message + ' ' + (($Error | Select-Object -First 3 | ForEach-Object { $_.ToString() }) -join ' ')) }
[Crumb.Hands]::Run()
`;
