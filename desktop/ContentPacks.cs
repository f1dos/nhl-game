using System;
using System.IO;
using System.Collections.Generic;
using System.Text;
using System.Security.Cryptography;
using System.Threading;
using System.Web.Script.Serialization;

// Only path keys found in the index are readable. The request URI is never a disk path.
internal static class ContentPacks {
    sealed class Slice {
        public string File;
        public long Offset;
        public int Count;
    }
    static readonly Dictionary<string,Slice> Entries=new Dictionary<string,Slice>(StringComparer.Ordinal);
    internal static readonly HashSet<string> ImageHosts=new HashSet<string>();
    internal static readonly List<string> Mounted=new List<string>();
    internal static readonly List<string> Sizes=new List<string>();
    internal static string PortraitProbe;
    internal static long ImagesServed;
    internal static readonly List<string> Issues=new List<string>();
    public sealed class ManifestRow {
        public long bytes {get;set;}
        public string sha256 {get;set;}
    }
    static Dictionary<string,ManifestRow> Expected;
    static readonly string Folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Content");
    internal static void Mount() {
        using(var reader=new StreamReader(Launcher.Resource("game/manifest.json")))
            Expected=new JavaScriptSerializer().Deserialize<Dictionary<string,ManifestRow>>(reader.ReadToEnd());
        foreach(string pack in new[]{"Core","Database","Languages","Models","Textures","Uniforms","Audio","Fonts","Gear","Motion","History","Rinks","Sound","Media","Alumni","Ice","Banners"}){
            bool optional=pack=="Gear" || pack=="Motion" || pack=="History" || pack=="Rinks" || pack=="Sound" || pack=="Media" || pack=="Alumni" || pack=="Ice" || pack=="Banners";
            string path=Path.Combine(Folder,pack+".hmp");
            if(optional&&!Expected.ContainsKey(pack)&&!File.Exists(path))continue;
            try{
                if(!File.Exists(path))throw new FileNotFoundException("Missing Content/"+pack+".hmp. Extract the entire ZIP into one folder.");
                if(Expected.ContainsKey(pack)&&new FileInfo(path).Length!=Expected[pack].bytes)
                    throw new InvalidDataException("Incorrect file size: "+pack+".hmp");
                LoadIndex(pack,path,optional);
            }catch(Exception e){
                if(!optional || !(e is IOException || e is InvalidDataException || e is FormatException || e is UnauthorizedAccessException))throw;
                Issues.Add(pack);
            }
        }
    }
    static void LoadIndex(string pack,string path,bool optional){
        // No partial registration if an index is truncated.
        var pending=new Dictionary<string,Slice>(StringComparer.Ordinal);
        var hosts=new HashSet<string>();
        string portrait=null;
        using(var f=new BinaryReader(File.OpenRead(path),Encoding.UTF8)){
            if(f.ReadUInt32()!=0x31504d48)throw new InvalidDataException(pack);
            int n=f.ReadInt32();
            if(n<1||n>250000)throw new InvalidDataException(pack);
            long first=long.MaxValue,end=0;
            for(int i=0;i<n;i++){
                string key=Encoding.UTF8.GetString(f.ReadBytes(f.ReadUInt16()));
                long at=f.ReadInt64(); int count=f.ReadInt32();
                if(count<1||count>67108864||at<0||at>f.BaseStream.Length-count)throw new InvalidDataException("Incomplete pack: "+pack);
                first=Math.Min(first,at);end=Math.Max(end,at+count);
                if(key.StartsWith("https://",StringComparison.Ordinal)){
                    if(pack!="Media")throw new InvalidDataException(pack);
                    var uri=new Uri(key);
                    hosts.Add(uri.GetLeftPart(UriPartial.Authority));
                    key=uri.AbsoluteUri;
                    if(portrait==null && uri.Host=="assets.nhle.com" && uri.AbsolutePath.StartsWith("/mugs/nhl/"))
                        portrait=key;
                }
                else if(optional && !key.StartsWith(pack.ToLowerInvariant()+"/",StringComparison.Ordinal))throw new InvalidDataException(pack);
                pending[key]=new Slice{File=path,Offset=at,Count=count};
            }
            if(first!=f.BaseStream.Position || end!=f.BaseStream.Length)throw new InvalidDataException("Truncated index: "+pack);
        }
        Sizes.Add(pack+":"+new FileInfo(path).Length.ToString(System.Globalization.CultureInfo.InvariantCulture));
        foreach(var pair in pending)Entries[pair.Key]=pair.Value;
        ImageHosts.UnionWith(hosts);
        if(portrait!=null)PortraitProbe=portrait;
        Mounted.Add(pack);
    }
    // The full disk scan runs only on demand, on a worker, with a bounded buffer.
    internal static void Check(CancellationToken cancel,Action<string> send){
        var json=new JavaScriptSerializer();
        long total=0,done=0;
        foreach(var pair in Expected)total+=pair.Value.bytes;
        var failed=new List<string>();
        var buffer=new byte[512*1024];
        int last=-1;
        foreach(var pair in Expected){
            string name=pair.Key;
            if(cancel.IsCancellationRequested)return;
            long start=done;
            try{
                using(var file=new FileStream(Path.Combine(Folder,name+".hmp"),FileMode.Open,FileAccess.Read,FileShare.Read,4096,FileOptions.SequentialScan))
                using(var hash=SHA256.Create()){
                    if(file.Length!=pair.Value.bytes)throw new IOException();
                    int count;
                    while((count=file.Read(buffer,0,buffer.Length))>0){
                        if(cancel.IsCancellationRequested)return;
                        hash.TransformBlock(buffer,0,count,null,0);
                        done+=count;
                        int pct=Math.Min(99,(int)(100*done/total));
                        if(last!=pct){
                            send(json.Serialize(new {kind="packs",percent=pct,pack=name}));
                            last=pct;
                        }
                    }
                    hash.TransformFinalBlock(buffer,0,0);
                    if(!String.Equals(BitConverter.ToString(hash.Hash).Replace("-",""),pair.Value.sha256,StringComparison.OrdinalIgnoreCase))failed.Add(name);
                }
            }catch(IOException){failed.Add(name);}
            catch(UnauthorizedAccessException){failed.Add(name);}
            done=start+pair.Value.bytes;
        }
        send(json.Serialize(new {kind="packs",percent=100,errors=failed}));
    }
    internal static Stream Read(string name,out string mime) {
        Slice e;
        mime=null;
        if(!Entries.TryGetValue(name,out e))return null;
        byte[] bytes=new byte[e.Count];
        using(var fd=new FileStream(e.File,FileMode.Open,FileAccess.Read,FileShare.Read,4096,FileOptions.RandomAccess)){
            fd.Position=e.Offset;
            for(int i=0;i<bytes.Length;){
                int got=fd.Read(bytes,i,bytes.Length-i);
                if(got==0)throw new EndOfStreamException();
                i+=got;
            }
        }
        if(name.StartsWith("https://",StringComparison.Ordinal)){
            System.Threading.Interlocked.Increment(ref ImagesServed);
            mime=bytes[0]==137?"image/png":bytes[0]==255?"image/jpeg":"image/webp";
        }
        return new MemoryStream(bytes,false);
    }
}
