// Bake seasonal and championship fabrics. Thread colours and crease coordinates
// match the inscription renderer in the club history dialog.
// csc /optimize+ /r:System.Drawing.dll /r:System.Web.Extensions.dll /out:weave.exe scripts/weave-banners.cs
// weave.exe <club library with clubs.json>
using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Threading.Tasks;
using System.Linq;
public class ClubPennant {
    public string id;
    public string[] colors;
    const int W=1800,H=2520;
    static readonly ImageCodecInfo Jpeg=ImageCodecInfo.GetImageEncoders().First(x=>x.MimeType=="image/jpeg");
    static byte Byte(double f) {return (byte)Math.Min(255,Math.Max(0,f));}
    static void Render(ClubPennant c,string path,bool champions,bool finalist=false) {
        int seed=c.id.Aggregate(11,(v,x)=>v*37+x);
        Color baseColor=ColorTranslator.FromHtml(c.colors[0]),trim=ColorTranslator.FromHtml(c.colors[1]);
        Color light=Color.FromArgb(242,235,214), gold=Color.FromArgb(203,161,87);
        if(Math.Abs(baseColor.R-trim.R)+Math.Abs(baseColor.G-trim.G)+Math.Abs(baseColor.B-trim.B)<115)
            trim=baseColor.GetBrightness()>.53 ? Color.FromArgb(32,38,53) : light;
        if(champions){
            // A darker central field with a second layer of gold braid.
            double gain=Math.Min(.92,.34/Math.Max(.14,baseColor.GetBrightness()));
            baseColor=Color.FromArgb(Byte(baseColor.R*gain),Byte(baseColor.G*gain),Byte(baseColor.B*gain));
        }
        if(finalist){
            gold=Color.FromArgb(180,198,219);
            double gain=Math.Min(.85,.29/Math.Max(.14,baseColor.GetBrightness()));
            baseColor=Color.FromArgb(Byte(baseColor.R*gain),Byte(baseColor.G*gain),Byte(baseColor.B*gain));
        }
        var thread=baseColor.GetBrightness()>.65?Color.FromArgb(23,27,42):light;
        var broad=new double[3600];var fine=new double[3600];
        var warp=new double[W];var weft=new double[H];
        for(int i=0;i<3600;i++){
            double x=(i-900.0)/W;
            double phase=seed%31*.23;
            broad[i]=.94+.074*Math.Sin(x*24+phase)+.043*Math.Sin(x*36.7+phase*.6)
                -.15*Math.Pow(.5+.5*Math.Cos(x*42+phase),6)+.022*Math.Sin(x*97+phase);
            fine[i]=Math.Cos(i*1.6);
        }
        byte[] rgb=new byte[W*H*3];
        for(int i=0;i<W;i++)warp[i]=Math.Sin(i*2.15);
        for(int i=0;i<H;i++)weft[i]=Math.Sin(i*2.3);
        var random=new Random(seed);
        double slope=champions?.28:.225+(seed%4)*.03;
        for(int y=0;y<H;y++){
            double v=(double)y/H,dy=(y-H*.342);
            double bend=Math.Sin(y*.002+seed%9)*11;
            for(int x=0;x<W;x++){
                int k=(y*W+x)*3;
                double u=x/(double)W,dx=x-W*.5,edge=Math.Min(x,W-1-x);
                double fold=broad[900+x+(int)(bend*(1+u)+dy*.044*(u-.5))];
                double d=Math.Min(edge,Math.Min(y,H-1-y)), bias=Math.Abs(dx)*slope;
                double bar=H-1-y-bias;
                double ring=Math.Sqrt(dx*dx+dy*dy);
                Color ink=baseColor;
                double seam=1;
                if(bar<300)ink=trim;
                if(bar<217)ink=baseColor;
                if(bar<171)ink=thread;
                if(bar<148)ink=baseColor;
                if(bar<57)ink=trim;
                if(d<80)ink=trim;
                if(d<56)ink=thread;
                if(d<48)ink=baseColor;
                if(y<99)ink=trim;
                if(y<24)ink=baseColor;
                if(ring<514)ink=thread;
                if(ring<502)ink=baseColor;
                if(ring<480)ink=trim;
                if(ring<451)ink=light;
                if(Math.Abs(ring-464)<3)ink=thread;
                if(Math.Abs(y-H*.59)<4&&edge>255)ink=gold;
                if(champions){
                    double arc=ring-566;
                    if(ring<522&&ring>484||Math.Abs(ring-448)<6||d<38||y<18||
                       Math.Abs(bar-306)<12||Math.Abs(bar-161)<15||
                       Math.Abs(bar-64)<23||Math.Abs(y-112)<8)ink=gold;
                    // Chevron ends and two rows of laurel leaves around the crest.
                    if(dy>-441 && dy<478 && Math.Abs(arc)<79 && Math.Abs(dx)>252){
                        double a=Math.Atan2(dy,Math.Abs(dx));
                        double phase=(a+1)*565;
                        double z=phase%66;
                        double vein=Math.Abs(arc)+.88*z-63;
                        if(Math.Abs(arc)<4 || (Math.Abs(vein)<15*Math.Sin(z*.0476)&&z<65)){
                            ink=gold;
                            seam=vein<0?1.19:.90;
                        }
                    }
                    if(Math.Abs(y-1471)<5&&edge>171||Math.Abs(y-1449)<2&&edge>197)ink=gold;
                    if(bar<58)ink=gold;
                    if(ink==gold){
                       seam*=1.08+.09*weft[y]+.10*warp[x]+.06*Math.Cos(.031*x+.003*y);
                    }
                }
                if(finalist){
                    // Two woven silver rails and a fluted rosette. Keep the centre
                    // free of decoration so clubs with square crests also fit.
                    if(edge<28||Math.Abs(edge-77)<7||bar<50||Math.Abs(bar-198)<16||
                      Math.Abs(y-111)<8||Math.Abs(y-1449)<5&&edge>184||Math.Abs(y-1471)<3&&edge>226)ink=gold;
                    if(ring>466&&ring<562){
                        double a=Math.Atan2(dx,dy);
                        if(ring<482||ring>543||Math.Abs(ring-495)<4)ink=gold;
                        if(ring>499&&ring<539&&Math.Sin(a*72+(ring-499)*.039)>.14)ink=gold;
                    }
                    if(edge>91&&edge<128&&Math.Abs((y+(int)edge)%114-50)<23&&y>191&&bar>321)ink=gold;
                    if(ink==gold)seam*=1.08+.076*weft[y]+.14*warp[x]+.14*Math.Cos(.022*x+.007*y);
                }
                if(d<12)seam=.55+d*.032;
                if(Math.Abs(d-32)<4||Math.Abs(ring-491)<4||Math.Abs(bar-306)<4&&edge>100||Math.Abs(y-111)<4){
                   var stitch=(int)(d==edge?y:x);
                   if(Math.Abs(ring-491)<4)stitch=(int)(Math.Atan2(dx,dy)*515+2000);
                   if(stitch%19<14){ink=gold;seam=stitch%19<2?.7:1.04;}
                }
                if(y<142&&edge<240){
                    var eye=Math.Sqrt(Math.Pow(edge-156,2)+Math.Pow(y-57,2));
                    if(eye<38){ink=gold;seam=.75+(y-28)*.009;}
                    if(eye<24)ink=Color.FromArgb(16,14,15);
                }
                double gloss=1-.18*(u-.42)*(u-.42)-.20*v*v;
                double stitchLight=.063*warp[x]+.045*weft[y]+.067*fine[(x+2*y)%3600]+.094*(random.NextDouble()-.5);
                double value=seam*fold*gloss*(1+stitchLight);
                double rim=6+(.5-v)*5+22*stitchLight;
                rgb[k]=Byte(ink.B*value+rim);rgb[k+1]=Byte(ink.G*value+rim);rgb[k+2]=Byte(ink.R*value+rim);
            }
        }
        using(var image=new Bitmap(W,H,PixelFormat.Format24bppRgb)){
            var b=image.LockBits(new Rectangle(0,0,W,H),ImageLockMode.WriteOnly,PixelFormat.Format24bppRgb);
            Marshal.Copy(rgb,0,b.Scan0,rgb.Length);image.UnlockBits(b);
            using(var settings=new EncoderParameters(1)){
                settings.Param[0]=new EncoderParameter(Encoder.Quality,95L);
                image.Save(path,Jpeg,settings);
            }
        }
    }
    public static void Main(string[] args){
        bool champions=args.Contains("--champions");
        var library=Path.GetFullPath(args[0]);
        var dir=Path.Combine(library,"Banners");Directory.CreateDirectory(dir);
        var serializer=new JavaScriptSerializer {MaxJsonLength=int.MaxValue};
        var teams=serializer.Deserialize<ClubPennant[]>(File.ReadAllText(Path.Combine(library,"clubs.json")));
        Parallel.ForEach(teams,new ParallelOptions{MaxDegreeOfParallelism=args.Contains("--serial")?1:4}, c=>{
            if(!System.Text.RegularExpressions.Regex.IsMatch(c.id,"^[A-Za-z0-9_-]+$"))throw new InvalidDataException(c.id);
            if(args.Contains("--finalists")||(!champions&&!args.Contains("--regular")))Render(c,Path.Combine(dir,"silver-"+c.id+".jpg"),false,true);
            if(args.Contains("--finalists"))return;
            if(champions||!args.Contains("--regular"))Render(c,Path.Combine(dir,"honour-"+c.id+".jpg"),true);
            if(!champions)Render(c,Path.Combine(dir,(c.id=="CON"?"_CON":c.id)+".jpg"),false);
        });
        Console.WriteLine(teams.Length+" clubs processed.");
    }
}
