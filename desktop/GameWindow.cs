using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Hockey Manager 27")]
[assembly: AssemblyProduct("Hockey Manager 27")]
[assembly: AssemblyVersion("0.9.0.0")]

static class Launcher {
    internal const string Title = "Hockey Manager 27";
    static readonly Assembly Assembly = typeof(Launcher).Assembly;
    internal static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Title);
    // WebView2 binds IndexedDB to both the profile path and the origin.
    // Reuse an existing installation without copying databases or holding
    // two simultaneous writers. Fresh installs use the current product name.
    internal static string Profile {
        get {
            if (Verify) return Path.Combine(Home,"TestProfile");
            var previous = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"NHL Manager 27","Profile");
            var current = Path.Combine(Home,"Profile");
            return Directory.Exists(previous) && !Directory.Exists(current) ? previous : current;
        }
    }
    internal static bool Verify;
    internal static Stream Resource(string name) { return Assembly.GetManifestResourceStream(name); }
    static byte[] Bytes(string name) {
        using (var stream = Resource(name))
        using (var dest = new MemoryStream()) {
            stream.CopyTo(dest);
            return dest.ToArray();
        }
    }
    static Assembly Resolve(object sender, ResolveEventArgs args) {
        var name = new AssemblyName(args.Name).Name;
        if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
        return Assembly.Load(Bytes(name+".dll"));
    }
    internal static string PrepareLoader() {
        string path = Path.Combine(Home,"Runtime","1.0.4402.50");
        Directory.CreateDirectory(path);
        foreach (var name in new[]{"WebView2Loader.dll","LICENSE.txt","NOTICE.txt"}) {
            string target = Path.Combine(path,name);
            byte[] binary = Bytes(name);
            if (File.Exists(target) && System.Linq.Enumerable.SequenceEqual(File.ReadAllBytes(target),binary)) continue;
            File.WriteAllBytes(target,binary);
        }
        return path;
    }
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static int Main(string[] args) {
        Verify = Array.IndexOf(args,"--verify") >= 0;
        AppDomain.CurrentDomain.AssemblyResolve += Resolve;
        try {
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
            catch (EntryPointNotFoundException) { SetProcessDPIAware(); }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            bool first;
            using (var mutex = new Mutex(true,Verify ? @"Local\NHLManager27.QA" : @"Local\NHLManager27",out first)) {
                if (!first) {
                    if(!Verify)MessageBox.Show("Hockey Manager 27 is already running.", Title);
                    return 2;
                }
                return Run();
            }
        } catch(Exception e) { return Fail(e); }
    }
    static int Run() {
        using (var game = new GameWindow()) {
            Application.Run(game);
            return game.ExitCode;
        }
    }
    internal static int Fail(Exception e) {
        Directory.CreateDirectory(Home);
        File.WriteAllText(Path.Combine(Home,Verify?"verify.log":"startup.log"), e.ToString());
        if (!Verify) MessageBox.Show("Could not start Hockey Manager 27.\nPlease check Microsoft Edge WebView2 Runtime.\n\n"+e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
        return 1;
    }
}

sealed class GameWindow : Form {
    const string Origin = "https://game.nhl-manager-27.localhost/";
    readonly WebView2 view = new WebView2();
    readonly Label message = new Label();
    FormWindowState previousState;
    Rectangle windowBounds;
    bool fullscreen;
    public int ExitCode;

    public GameWindow() {
        Text = Launcher.Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(31,32,38);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(940,620);
        Size = new Size(1360,820);
        WindowState = FormWindowState.Maximized;
        KeyPreview = true;
        message.Dock=DockStyle.Fill;
        message.ForeColor=Color.FromArgb(193,180,216);
        message.Font=new Font("Segoe UI",24,FontStyle.Bold);
        message.Text=Launcher.Title;
        message.TextAlign=ContentAlignment.MiddleCenter;
        view.Dock=DockStyle.Fill;
        view.DefaultBackgroundColor=BackColor;
        view.AllowExternalDrop=false;
        Controls.Add(view);
        Controls.Add(message);
        message.BringToFront();
        Shown+=Initialize;
        view.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.F11){e.Handled=true;ToggleFullScreen();}};
    }
    void ToggleFullScreen() {
        if(!fullscreen){
            var bounds=Screen.FromControl(this).Bounds;
            previousState=WindowState;
            windowBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
            WindowState=FormWindowState.Normal;
            FormBorderStyle=FormBorderStyle.None;
            Bounds=bounds;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable;
            Bounds=windowBounds;
            WindowState=previousState;
        }
        fullscreen=!fullscreen;
    }
    static string Mime(string path){
        switch(Path.GetExtension(path).ToLowerInvariant()){
            case ".html":return "text/html; charset=utf-8";
            case ".js":return "text/javascript; charset=utf-8";
            case ".css":return "text/css; charset=utf-8";
            case ".jpg":return "image/jpeg";
            case ".png":return "image/png";
            case ".svg":return "image/svg+xml";
            case ".webp":return "image/webp";
            case ".glb":return "model/gltf-binary";
            case ".wav":return "audio/wav";
            case ".woff2":return "font/woff2";
            default:return "application/octet-stream";
        }
    }
    static void Serve(object sender,CoreWebView2WebResourceRequestedEventArgs e) {
        var core=(CoreWebView2)sender;
        var uri=new Uri(e.Request.Uri);
        string file=uri.AbsolutePath.TrimStart('/');
        if(file=="")file="index.html";
        // Only packaged, named resources are visible to the renderer.
        // No local web server, navigation to the filesystem or open port.
        Stream data=Launcher.Resource("game/"+file);
        bool found=data!=null;
        e.Response=core.Environment.CreateWebResourceResponse(data,found?200:404,found?"OK":"Not Found",
            "Content-Type: "+Mime(file)+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
    }
    async void Initialize(object sender,EventArgs args){
        try {
            CoreWebView2Environment.SetLoaderDllFolderPath(Launcher.PrepareLoader());
            var env=await CoreWebView2Environment.CreateAsync(null,Launcher.Profile);
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.AddWebResourceRequestedFilter(Origin+"*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=Serve;
            core.NavigationStarting+=(s,e)=>{e.Cancel=!e.Uri.StartsWith(Origin,StringComparison.Ordinal);};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.WebMessageReceived+=(s,e)=>{
                if(!e.Source.StartsWith(Origin,StringComparison.Ordinal))return;
                if(e.WebMessageAsJson=="\"fullscreen\"")BeginInvoke(new Action(ToggleFullScreen));
                if(e.WebMessageAsJson=="\"exit\"")BeginInvoke(new Action(Close));
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if(window===window.top && location.origin+'/'==='"+Origin+"'){Object.defineProperty(window,'nhlDesktop',{value:true});}");
            core.NavigationCompleted+=(s,e)=>{
                if(!e.IsSuccess){
                    ExitCode=Launcher.Fail(new InvalidOperationException(e.WebErrorStatus.ToString()));Close();return;
                }
                message.Hide();
                view.Focus();
            };
            core.Navigate(Origin);
            if(Launcher.Verify)await Verify(core);
        } catch(Exception error){
            if(!IsDisposed){ExitCode=Launcher.Fail(error); Close();}
        }
    }
    async System.Threading.Tasks.Task<string> WaitFor(CoreWebView2 core,string js,int seconds){
        var watch=Stopwatch.StartNew();
        while(watch.Elapsed.TotalSeconds<seconds) {
            await System.Threading.Tasks.Task.Delay(160);
            var value=await core.ExecuteScriptAsync(js);
            if(value!="null" && value!="false" && value!="undefined")return value;
        }
        throw new TimeoutException(js+" "+await core.ExecuteScriptAsync("document.body.innerText.slice(0,240)"));
    }
    async System.Threading.Tasks.Task Verify(CoreWebView2 core){
        // Isolated profile: don't read or mutate the player's saved careers.
        string menu=await WaitFor(core,"document.querySelector('.menu-options') && window.nhlDesktop && document.querySelector('.desktop-actions')?.innerText",35);
        await core.ExecuteScriptAsync("localStorage.setItem('nhl.arena.quality','high')");
        core.Navigate(Origin+"?demo=broadcast&home=TOR&away=MTL&lang=en");
        await WaitFor(core,"document.querySelector('.kg-choice') && (document.querySelector('.kg-choice').click(),true)",35);
        await WaitFor(core,"document.querySelectorAll('.kg-options button')[3] && (document.querySelectorAll('.kg-options button')[3].click(),true)",8);
        await WaitFor(core,"document.querySelector('footer .kg-primary') && (document.querySelector('footer .kg-primary').click(),true)",8);
        string arena=await WaitFor(core,"window.__arena3d?.renders>10 && window.__arena3d.dressedOnIce===12 && window.__arena3d",80);
        File.WriteAllText(Path.Combine(Launcher.Home,"verify.log"),menu+"\n"+arena);
        Close();
    }
}
