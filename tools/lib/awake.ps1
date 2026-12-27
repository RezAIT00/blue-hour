# Keeps the screen awake while this process lives, and writes down every change of the screen's state. Changes no setting of the PC:
# it is the request a video player makes (SetThreadExecutionState), and it ends with the process. It cannot switch on a screen that is already off.
param([int]$Seconds = 0, [switch]$OnlyWatch)
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Windows.Forms;
public class Awake : Form {
  [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);
  [DllImport("user32.dll")] static extern IntPtr RegisterPowerSettingNotification(IntPtr h, ref Guid g, int f);
  [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Setting { public Guid Id; public uint Length; public int Data; }
  static Guid Display = new Guid("6fe69556-704a-47a0-8f24-c28d936fda47");
  public static void Say(string s) { Console.WriteLine(DateTimeOffset.Now.ToString("yyyy-MM-ddTHH:mm:ss.fffzzz") + " " + s); Console.Out.Flush(); }
  public Awake(int seconds, bool request) {
    ShowInTaskbar = false; Opacity = 0; WindowState = FormWindowState.Minimized; FormBorderStyle = FormBorderStyle.FixedToolWindow;
    RegisterPowerSettingNotification(Handle, ref Display, 0);
    if (request) Say("request " + (SetThreadExecutionState(0x80000003) == 0 ? "refused" : "granted: keep screen and system awake")); else Say("watching only");
    if (seconds > 0) { var t = new Timer(); t.Interval = seconds * 1000; t.Tick += delegate { Application.ExitThread(); }; t.Start(); }
  }
  protected override void SetVisibleCore(bool v) { base.SetVisibleCore(false); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x218 && m.WParam.ToInt64() == 0x8013) { var s = (Setting)Marshal.PtrToStructure(m.LParam, typeof(Setting)); if (s.Id == Display) Say("screen " + (s.Data == 0 ? "off" : s.Data == 1 ? "on" : "dimmed")); }
    base.WndProc(ref m);
  }
}
'@
$form = New-Object Awake($Seconds, (-not $OnlyWatch))
[System.Windows.Forms.Application]::Run()
[Awake]::Say('end')
[void][Awake]::SetThreadExecutionState(0x80000000L)
