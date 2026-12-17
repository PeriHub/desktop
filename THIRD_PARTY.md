# Third-party software

<!-- Written by tools/third_party.py -->

PeriHub Desktop with PeriHub v4.0.0 and PeriLab v3.1.1 contains the software below. Each part
keeps its own license. PeriHub and the PeriLab solver are separate programs; PeriHub starts the solver and talks to it over
HTTP. Paths are those in the app's folder `resources`.

| Part | License | License texts |
| --- | --- | --- |
| PeriHub and this app | Sustainable Use License, `ee` folders: PeriHub Enterprise License | `LICENSE.md`, `perihub/` |
| PeriLab ([source](https://github.com/PeriHub/PeriLab.jl/tree/v3.1.1)) | BSD-3-Clause | `perilab/LICENSE.md` |
| Libraries of the solver | see below | `solver/share/julia/artifacts/*/share/licenses/` |
| Julia and its packages in the solver | mostly MIT, see below | `licenses/perilab.txt` |
| Packages of the web interface | MIT, ISC, BSD, Apache-2.0, OFL-1.1 | `licenses/perihub-web.txt` |
| Python and its packages | PSF-2.0, mostly MIT, BSD, Apache-2.0; paramiko, psycopg: LGPL | `python/LICENSE.txt`, `python/Lib/site-packages/*.dist-info/` |
| Electron and Chromium | MIT, BSD and others | `LICENSE.electron.txt`, `LICENSES.chromium.html`, next to `resources` |

## The solver and the GPL

The compiled solver (`solver/`) contains libraries under the GNU General Public License (GPL). PeriLab's own source code is
under the BSD-3-Clause license, but anyone who passes on the compiled solver has to follow the terms of the GPL as well. You
may replace its libraries with versions of your own.

The source code of PeriLab, the libraries and the scripts that build them is at the links on this page. If one of them
doesn't work, please open an [issue](https://github.com/PeriHub/desktop/issues).

## Libraries that come with Julia (`solver/bin`)

| Library | License | Source code |
| --- | --- | --- |
| SuiteSparse 7.8.3 | UMFPACK, SPQR, RBio: GPL-2.0-or-later; CHOLMOD: LGPL-2.1-or-later and GPL-2.0-or-later; BTF, KLU, LDL: LGPL-2.1-or-later; others BSD-3-Clause | [source](https://github.com/DrTimothyAldenDavis/SuiteSparse/tree/v7.8.3) |
| GMP, MPFR, libgit2 and others | LGPL-3.0-or-later, GPL-2.0 with an exception for linking, and others, see `licenses/perilab.txt` | [Julia with all libraries](https://github.com/JuliaLang/julia/releases/download/v1.12.7/julia-1.12.7-full.tar.gz) |
| libgcc, libgfortran, libstdc++, libgomp, libquadmath | GPL-3.0-or-later with the GCC Runtime Library Exception; libquadmath: LGPL-2.1-or-later | [source](https://gcc.gnu.org/releases.html) |

## Other libraries of the solver (`solver/share/julia/artifacts`)

| Library | License | Source code |
| --- | --- | --- |
| Cairo 1.18.8 | LGPL-2.1 or MPL-1.1 | [source](https://cairographics.org/releases/cairo-1.18.6.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/84142743c6becd5490cd2313f79f67f8e52dcfa3/C/Cairo/build_tarballs.jl) |
| cddlib 0.94.15 | GPL-2.0-or-later | [source](https://github.com/cddlib/cddlib/tree/aff2477f8ab25e826da93c6650731dd1717d6b4a), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/304eff0f5d7f2bdf8952024b37328662f6d2808c/C/cddlib/build_tarballs.jl) |
| FLTK 1.3.8 | LGPL-2.0 with an exception for static linking | [source](https://www.fltk.org/pub/fltk/1.3.8/fltk-1.3.8-source.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/cb088c7858dfb5698d4e0bfb6ab2180c92bbd351/F/FLTK/build_tarballs.jl) |
| GettextRuntime 0.22.4 | LGPL-2.1-or-later, programs GPL-3.0-or-later | [source](https://ftp.gnu.org/pub/gnu/gettext/gettext-0.22.4.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/cb0171387ed629001ee481e4a960245fdce431e4/G/GettextRuntime/build_tarballs.jl) |
| Glib 2.90.2 | LGPL-2.1-or-later | [source](https://ftp.gnome.org/pub/gnome/sources/glib/2.90/glib-2.90.2.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/eb93c2ac9d603707f0209082214c3fe670fa267d/G/Glib/build_tarballs.jl) |
| gmsh 4.15.0 | GPL-2.0-or-later with an exception for METIS, OpenCASCADE and others | [source](https://gmsh.info/src/gmsh-4.15.0-source.tgz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/7afda7322300700bdf1bf47ab6042b835e353056/G/gmsh/build_tarballs.jl) |
| Libiconv 1.18.1 | LGPL-2.1-or-later, program GPL-3.0-or-later | [source](https://ftp.gnu.org/pub/gnu/libiconv/libiconv-1.18.tar.gz) |
| LinearElasticity 5.0.1 | GPL-3.0 | [source](https://github.com/ISCDtoolbox/LinearElasticity/tree/58ace131fd1af9293ded9f84f2a6447147a8ecdc), [source](https://github.com/ISCDtoolbox/Commons/tree/57f0b0ed46d45a12fa60c42bce2c6fa73c84bc30), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/09e9e529d356fdf4f40e8e63bf2595adba9ba539/L/LinearElasticity/build_tarballs.jl) |
| Lz4 1.11.1 | BSD-2-Clause, programs GPL-2.0-or-later | [source](https://github.com/lz4/lz4/tree/aa4647fad575d01a874aaaadcdbe8e6a40e072f5), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/c4c77c71bda1fe27fdd3af3a7e85346023aef646/L/Lz4/build_tarballs.jl) |
| MicrosoftMPI 10.1.5 | Microsoft's license terms, free to redistribute, no source code | [download](https://download.microsoft.com/download/7/2/7/72731ebb-b63c-4170-ade7-836966263a8f/msmpisetup.exe), [download](https://download.microsoft.com/download/7/2/7/72731ebb-b63c-4170-ade7-836966263a8f/msmpisdk.msi), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/7cd07e8de34a0ff64fc59fd2c748d514fd85b1df/M/MicrosoftMPI/build_tarballs.jl) |
| MMG 5.8.0 | LGPL-3.0-or-later | [source](https://github.com/MmgTools/mmg/tree/4d8232c8aebfed877935d75d4d4a67e850962422), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/2f3ae75e65d4fe045e4aaa047289c064c86cc02c/M/MMG/build_tarballs.jl) |
| OCCT 7.9.3 | LGPL-2.1 with the Open CASCADE exception | [source](https://github.com/Open-Cascade-SAS/OCCT/tree/a016080bf6738d6aeae020badee4e888ad1540a5), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/c197d870c5ae1a7e86694cb274128c3d435e17ae/O/OCCT/build_tarballs.jl) |
| SCOTCH 7.0.11 | CeCILL-C | [source](https://gitlab.inria.fr/scotch/scotch/-/tree/626b88ce70edabb993bbee463f6c28ae2899af69), [source](https://github.com/conda-forge/scotch-feedstock/tree/73cc602e57759cd4a12823586aa46e29d7a7e6f7), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/aec836f30549cdb21c64cd99855bd58b46a9856e/S/SCOTCH/build_tarballs.jl) |
| XZ 5.8.5 | 0BSD, some scripts GPL-2.0-or-later | [source](https://github.com/tukaani-project/xz/tree/4ff438ec456af147cd881dc2e168c7d555ef5b51), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/fe80dd21b52c09fdda4616b5158028c5883ccbb9/X/XZ/build_tarballs.jl) |
| Arpack 3.5.2 | permissive | [source](https://github.com/opencollab/arpack-ng/tree/9233f7f86f063ca6ca3793cb54dec590eb146e10), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/120697e21716fa396e3aef769b9729d575e94890/A/Arpack/Arpack@3.5/build_tarballs.jl) |
| Blosc 1.21.8 | permissive | [source](https://github.com/Blosc/c-blosc/tree/34c47e36ac3edcb1954d0eab9c38d7efd8816e7c), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/98a875cab559e1a99f07ef9205af5663c2df28f4/B/Blosc/build_tarballs.jl) |
| Bzip2 1.0.10 | permissive | [source](https://sourceware.org/pub/bzip2/bzip2-1.0.8.tar.gz) |
| Dierckx 0.2.0 | permissive | [source](https://github.com/scipy/scipy/releases/download/v1.15.1/scipy-1.15.1.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/a9459d72fa23d199bfc1ca23f2969dbdfb8c73a9/D/Dierckx/build_tarballs.jl) |
| Exodus 9.4.0 | permissive | [source](https://github.com/gsjaardema/seacas/tree/2f0c364b145df6fb8ac5cb29f80a72b24732b7f4), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/99340602914259c2733f4a076f2e26f2c1506815/E/Exodus/build_tarballs.jl) |
| Expat 2.11.0 | permissive | [source](https://github.com/libexpat/libexpat/releases/download/R_2_11_0/expat-2.11.0.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/ff5e6f4ea40d4a06b4824785e77b0ea7becd776b/E/Expat/build_tarballs.jl) |
| Fmt 11.1.1 | permissive | [source](https://github.com/fmtlib/fmt/tree/e3ddede6c4ee818825c4e5a6dfa1d384860c27d9), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/216e92fe78f36c291e9f0a18cb992a1736aa401c/F/Fmt/build_tarballs.jl) |
| Fontconfig 2.18.4 | permissive | [source](https://gitlab.freedesktop.org/api/v4/projects/890/packages/generic/fontconfig/2.18.4/fontconfig-2.18.4.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/e0446459675ea6bfddd14c9ca8e4b8a2b021c93a/F/Fontconfig/build_tarballs.jl) |
| FreeType2 2.15.0 | permissive | [source](https://download.savannah.gnu.org/releases/freetype/freetype-2.15.0.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/be9c58495dc015c3492633c0ddebb061d0312432/F/FreeType2/build_tarballs.jl) |
| HDF5 1.14.6 | permissive | [source](https://support.hdfgroup.org/releases/hdf5/v1_14/v1_14_6/downloads/hdf5-1.14.6.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/ae13b4863a6969ae7495cf64d83ccadae57e3940/H/HDF5/build_tarballs.jl) |
| Hwloc 2.14.0 | permissive | [source](https://download.open-mpi.org/release/hwloc/v2.14/hwloc-2.14.0.tar.bz2), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/ec4a4651799f7143f515662fb790ba873931ac9f/H/Hwloc/Hwloc@2.14.0/build_tarballs.jl) |
| JpegTurbo 3.2.1 | permissive | [source](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.1/libjpeg-turbo-3.2.1.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/1bca4990b7cba51caa0f106ea88a74f0b677197a/J/JpegTurbo/build_tarballs.jl) |
| libaec 1.1.8 | permissive | [source](https://gitlab.dkrz.de/k202009/libaec/-/tree/f495d5328a6bc17f93356c4784ef0065f3c4806e), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/2c42e448130296eda32331644f1221c6feecec53/L/libaec/build_tarballs.jl) |
| Libffi 3.4.7 | permissive | [source](https://github.com/libffi/libffi/releases/download/v3.4.7/libffi-3.4.7.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/15db5a48d1e90a33cb79fc52f9c690771d051cc2/L/Libffi/build_tarballs.jl) |
| libpng 1.6.59 | permissive | [source](https://sourceforge.net/projects/libpng/files/libpng16/1.6.59/libpng-1.6.59.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/ecf245d52c0b0d4b869f0f39349644a2776f1273/L/libpng/build_tarballs.jl) |
| libzip 1.12.1 | permissive | [source](https://github.com/nih-at/libzip/tree/8e037534ccd62f444abbe4ce265443ee74bbfeb3), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/1d12efc76c2656e56e38ffeed9a4fe8e4bf3d597/L/libzip/build_tarballs.jl) |
| LLVMExtra 0.0.62 | permissive | [source](https://github.com/JuliaLLVM/LLVM.jl/tree/600f7f3bee917fd9e0873a5e2eddfb9903e98696), [source](https://github.com/phracker/MacOSX-SDKs/releases/download/10.15/MacOSX10.14.sdk.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/2f6aaaac9ef0179da0baf8d1b4ef5d629d023e36/L/LLVMExtra/build_tarballs.jl) |
| LLVMOpenMP 23.1.1 | permissive | [source](https://github.com/llvm/llvm-project/releases/download/llvmorg-23.1.1/llvm-project-23.1.1.src.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/62b0f5e2f33701e54078f9de1ae61215b2e75174/L/LLVMOpenMP/build_tarballs.jl) |
| METIS 5.1.4 | permissive | [source](https://github.com/amontoison/METIS/tree/e827ffed17d56a4ac1add9cc33342c453a06c209), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/16127abd77803eebbf36a1ea94711aa7bf12ab28/M/METIS/METIS@5/build_tarballs.jl) |
| NetCDF 401.900.300 | permissive | [source](https://downloads.unidata.ucar.edu/netcdf-c/4.9.3/netcdf-c-4.9.3.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/be687775d28974875da750431d7bcd231082160c/N/NetCDF/build_tarballs.jl) |
| OpenSpecFun 0.5.6 | permissive | [source](https://github.com/JuliaMath/openspecfun/tree/62131ebd8047551b4f2df1d95ccd29546e48c6fa), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/a09b23447486767cbc7f74078c5b2ecdbdbbdeaa/O/OpenSpecFun/build_tarballs.jl) |
| Pixman 0.46.4 | permissive | [source](https://www.cairographics.org/releases/pixman-0.46.4.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/be0f393bb5a60d9e8f8d13f709ab8445270df9f7/P/Pixman/build_tarballs.jl) |
| XML2 2.13.9 | permissive | [source](https://download.gnome.org/sources/libxml2/2.13/libxml2-2.13.9.tar.xz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/20fc3e3235b3776492ab2d3f60bce93acb966bc3/X/XML2/build_tarballs.jl) |
| Zstd 1.6.0 | permissive | [source](https://github.com/facebook/zstd/releases/download/v1.6.0/zstd-1.6.0.tar.gz), [build script](https://github.com/JuliaPackaging/Yggdrasil/blob/8a9d1db7cd0f7502312f78551b0b64b69e61bf42/Z/Zstd/build_tarballs.jl) |
