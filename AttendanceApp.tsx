
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  ArrowRight, 
  ChevronLeft, 
  ChevronRight, 
  Search,
  Plus,
  Trash2,
  Edit,
  X,
  LayoutGrid,
  Phone,
  Hash,
  BriefcaseIcon,
  Camera,
  User,
  HeartPulse,
  History,
  ShieldCheck,
  CalendarDays,
  FileText,
  UserMinus,
  Clock,
  Briefcase,
  Settings,
  MoreVertical,
  Download,
  FileSpreadsheet,
  UploadCloud,
  AlertTriangle,
  Gift,
  Users,
  Calendar as CalendarIcon,
  Save,
  UserCircle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ATTENDANCE_EMPLOYEES, STATUS_OPTIONS, Employee, HOLIDAYS_2026 } from './attendanceData';

interface AttendanceAppProps {
  onBack: () => void;
}

interface PenaltyRecord {
  id: string;
  date: string;
  reason: string;
  amount: string; 
}

interface Holiday {
  date: string;
  name: string;
}

// Helper Component for Quick Date Entry (DD/MM)
const DateInput = ({ value, onChange, placeholder, className }: { value: string, onChange: (val: string) => void, placeholder?: string, className?: string }) => {
    const [display, setDisplay] = useState('');
    
    useEffect(() => {
        if(value) {
            const d = new Date(value);
            if(!isNaN(d.getTime())) setDisplay(`${d.getDate()}/${d.getMonth()+1}`);
        } else {
            setDisplay('');
        }
    }, [value]);

    const handleBlur = () => {
        if(!display.trim()) { onChange(''); return; }
        // Extract numbers (handles 5/6, 5-6, 5 6, etc.)
        const parts = display.match(/(\d+)/g);
        if(parts && parts.length >= 2) {
             const d = parseInt(parts[0]);
             const m = parseInt(parts[1]);
             // Hardcoded to 2026 based on app context
             if(d > 0 && d <= 31 && m > 0 && m <= 12) {
                 const iso = `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                 onChange(iso);
                 setDisplay(`${d}/${m}`);
             } else {
                 // Revert if invalid
                 if(value) {
                     const old = new Date(value);
                     setDisplay(`${old.getDate()}/${old.getMonth()+1}`);
                 } else {
                     setDisplay('');
                 }
             }
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    };

    return (
        <input 
            type="text" 
            dir="ltr" 
            placeholder={placeholder} 
            value={display} 
            onChange={e => setDisplay(e.target.value)} 
            onBlur={handleBlur} 
            onKeyDown={handleKeyDown}
            className={className} 
        />
    );
}

const AttendanceApp: React.FC<AttendanceAppProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<'ATTENDANCE' | 'EMPLOYEES' | 'HOLIDAYS' | 'PENALTIES'>('ATTENDANCE');
  const [currentDate, setCurrentDate] = useState(new Date(2026, 0, 1));
  const [attendanceData, setAttendanceData] = useState<Record<string, Record<string, string>>>({});
  const [penaltiesData, setPenaltiesData] = useState<Record<string, PenaltyRecord[]>>({});
  const [employees, setEmployees] = useState<Employee[]>(ATTENDANCE_EMPLOYEES);
  
  // Dynamic Holidays State
  const [holidays, setHolidays] = useState<Holiday[]>(HOLIDAYS_2026);
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);

  // Penalty Form State
  const [pDate, setPDate] = useState('');
  const [pReason, setPReason] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pEmpId, setPEmpId] = useState('');

  // Employee Modal & View State
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showSummary, setShowSummary] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [form, setForm] = useState<Partial<Employee>>({});
  const [editingCell, setEditingCell] = useState<{ empId: string, dateKey: string } | null>(null);
  
  useEffect(() => {
    try {
        const savedAtt = localStorage.getItem('tamam_v3_data');
        const savedEmp = localStorage.getItem('tamam_v3_employees');
        const savedPenalties = localStorage.getItem('tamam_v3_penalties');
        const savedHolidays = localStorage.getItem('tamam_v3_holidays');
        
        if (savedAtt) setAttendanceData(JSON.parse(savedAtt));
        if (savedEmp) {
             const parsedEmp = JSON.parse(savedEmp);
             if (Array.isArray(parsedEmp)) {
                 if (parsedEmp.length === 0) setEmployees(ATTENDANCE_EMPLOYEES);
                 else {
                    setEmployees(parsedEmp);
                 }
             }
        }
        if (savedPenalties) setPenaltiesData(JSON.parse(savedPenalties));
        if (savedHolidays) setHolidays(JSON.parse(savedHolidays));
    } catch (e) {
        console.error("Error loading data", e);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('tamam_v3_data', JSON.stringify(attendanceData));
    localStorage.setItem('tamam_v3_employees', JSON.stringify(employees));
    localStorage.setItem('tamam_v3_penalties', JSON.stringify(penaltiesData));
    localStorage.setItem('tamam_v3_holidays', JSON.stringify(holidays));
  }, [attendanceData, employees, penaltiesData, holidays]);

  // Helper: Normalize Status
  const getNormalizedStatus = (val: any): string => {
    if (!val || typeof val !== 'string') return 'empty';
    const exact = STATUS_OPTIONS.find(o => o.value === val);
    if (exact) return exact.value;

    if (val.includes('بدل عيد')) return 'holiday_allowance';
    if (val.includes('منتظم')) return 'work';
    if (val.includes('مامورية') || val.includes('مأمورية')) return 'mission_aswan1';
    if (val.includes('راحة')) return 'rest';
    if (val.includes('سنوي')) return 'annual';
    if (val.includes('مرضي')) return 'sick';
    if (val.includes('اصابة') || val.includes('إصابة')) return 'injury';
    if (val.includes('غياب')) return 'absent';
    
    const byLabel = STATUS_OPTIONS.find(o => o.label === val);
    if (byLabel) return byLabel.value;

    return val;
  };

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: lastDay }, (_, i) => {
      const date = new Date(year, month, i + 1);
      const dateKey = `${year}-${(month + 1).toString().padStart(2, '0')}-${(i + 1).toString().padStart(2, '0')}`;
      const holiday = holidays.find(h => h.date === dateKey);
      return {
        date,
        dayName: new Intl.DateTimeFormat('ar-EG', { weekday: 'short' }).format(date),
        dayNumber: i + 1,
        dateKey,
        isFriday: date.getDay() === 5,
        holidayName: holiday ? holiday.name : null,
        isHoliday: !!holiday
      };
    });
  }, [currentDate, holidays]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const name = emp.name || '';
      const code = emp.code || '';
      const matchesSearch = name.includes(searchQuery) || code.includes(searchQuery);
      
      let matchesCategory = true;
      if (categoryFilter === 'ALL') {
          matchesCategory = true;
      } else if (categoryFilter === 'MANAGERS') {
          matchesCategory = emp.jobTitle.includes('مدير') || emp.jobTitle.includes('مشرف');
      } else {
          matchesCategory = emp.category === categoryFilter;
      }
      
      return matchesSearch && matchesCategory;
    });
  }, [employees, searchQuery, categoryFilter]);

  const getStatus = (empId: string, dateKey: string): string => {
    const savedValue = attendanceData[empId]?.[dateKey];
    if (savedValue) return savedValue;
    return 'empty';
  };

  const getStatusLabel = (status: string) => {
    if (status === 'empty') return '';
    return STATUS_OPTIONS.find(o => o.value === status)?.label || status;
  };

  const getStatusClass = (status: string) => {
    const norm = getNormalizedStatus(status);
    return STATUS_OPTIONS.find(o => o.value === norm)?.colorClass || 'bg-slate-100 text-slate-800 border-slate-300 font-medium';
  };

  const saveStatus = (empId: string, dateKey: string, value: string) => {
    const mappedOption = STATUS_OPTIONS.find(o => o.label === value);
    const finalValue = mappedOption ? mappedOption.value : (value === '' ? 'empty' : value);

    setAttendanceData(prev => ({
      ...prev,
      [empId]: { ...(prev[empId] || {}), [dateKey]: finalValue }
    }));
    setEditingCell(null);
  };

  const calculateAge = (dateStr?: string) => {
    if (!dateStr) return 0;
    const birth = new Date(dateStr);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    return age;
  };

  const calculateServiceYears = (hireDateStr?: string) => {
      if (!hireDateStr) return 0;
      const hire = new Date(hireDateStr);
      const today = new Date();
      let years = today.getFullYear() - hire.getFullYear();
      if (today.getMonth() < hire.getMonth() || (today.getMonth() === hire.getMonth() && today.getDate() < hire.getDate())) years--;
      return years;
  };

  const calculateRetirementRemaining = (birthDateStr?: string) => {
    if (!birthDateStr) return '-';
    const birth = new Date(birthDateStr);
    const retirementAge = 60;
    const retirementDate = new Date(birth.getFullYear() + retirementAge, birth.getMonth(), birth.getDate());
    const today = new Date();
    if (today >= retirementDate) return 'تم التقاعد';
    let years = retirementDate.getFullYear() - today.getFullYear();
    let months = retirementDate.getMonth() - today.getMonth();
    if (months < 0) { years--; months += 12; }
    return `${years} سنة و ${months} شهر`;
  };

  // --- EMPLOYEE MANAGEMENT ACTIONS ---
  const handleSaveEmployee = () => {
    if (!form.name || !form.code) {
        alert('الاسم والكود حقول مطلوبة');
        return;
    }

    const updatedEmp: Employee = {
        id: form.id || Date.now().toString(),
        name: form.name,
        code: form.code,
        jobTitle: form.jobTitle || '',
        category: form.category || 'الحركة',
        annualBalance: Number(form.annualBalance) || 21,
        hireDate: form.hireDate,
        birthDate: form.birthDate,
        phoneNumber: form.phoneNumber,
        phoneNumber2: form.phoneNumber2,
        photoUrl: form.photoUrl
    };

    if (modalMode === 'ADD') {
        setEmployees(prev => [...prev, updatedEmp]);
        alert('تم إضافة الموظف بنجاح');
    } else {
        setEmployees(prev => prev.map(e => e.id === form.id ? updatedEmp : e));
        if (selectedEmployee && selectedEmployee.id === updatedEmp.id) {
            setSelectedEmployee(updatedEmp);
        }
        alert('تم تعديل البيانات بنجاح');
    }
    setIsModalOpen(false);
  };

  const handleDeleteEmployee = () => {
      if (!form.id) return;
      if (window.confirm('هل أنت متأكد من حذف هذا الموظف؟ لا يمكن التراجع عن هذا الإجراء.')) {
          setEmployees(prev => prev.filter(e => e.id !== form.id));
          if (selectedEmployee && selectedEmployee.id === form.id) {
              setSelectedEmployee(null); // Go back to list
          }
          setIsModalOpen(false);
      }
  };

  const openAddModal = () => {
      setModalMode('ADD');
      setForm({
          name: '',
          code: '',
          jobTitle: '',
          category: 'الحركة',
          annualBalance: 21,
          phoneNumber: '',
          phoneNumber2: '',
          photoUrl: '',
      });
      setIsModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
      setModalMode('EDIT');
      setForm({ ...emp });
      setIsModalOpen(true);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (ev) => {
            setForm(prev => ({ ...prev, photoUrl: ev.target?.result as string }));
        };
        reader.readAsDataURL(file);
    }
  };

  const handleImportEmployees = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
      
      let rows = data;
      if (rows.length > 0) {
          const firstRow = rows[0].map(c => String(c));
          if (firstRow.some(c => c.includes('الاسم') || c.includes('Name'))) {
              rows = rows.slice(1);
          }
      }

      const newEmployees: Employee[] = rows.map((row: any, index: number) => {
          const name = row[0];
          const code = row[1];
          const job = row[2] || '';
          const balance = row[3];
          const hire = row[4];
          const birth = row[5];
          const phone1 = row[6];
          const phone2 = row[7];

          const parseExcelDate = (val: any) => {
              if (!val) return '';
              if (typeof val === 'number') {
                  const date = new Date(Math.round((val - 25569) * 86400 * 1000));
                  return date.toISOString().split('T')[0];
              }
              if (typeof val === 'string') {
                  const parts = val.split(/[\/\-.]/);
                  if (parts.length === 3) {
                      if (parseInt(parts[0]) > 1900) return `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}`;
                      return `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
                  }
              }
              return '';
          };

          let category = 'عام';
          if (job.includes('جروسري')) category = 'جروسري';
          else if (job.includes('اتوبيس')) category = 'اتوبيسات';
          else if (job.includes('فريش')) category = 'فريش';
          else if (job.includes('غسيل')) category = 'عمال غسيل';
          else if (job.includes('مشرف') || job.includes('حركه') || job.includes('مدير')) category = 'الحركة';
          else if (job.includes('مركبات')) category = 'مركبات';

          return {
              id: code ? String(code) : `emp-${Date.now()}-${index}`,
              name: name || `موظف ${index + 1}`,
              code: code ? String(code) : '',
              jobTitle: job,
              category: category,
              annualBalance: Number(balance) || 21,
              hireDate: parseExcelDate(hire),
              birthDate: parseExcelDate(birth),
              phoneNumber: phone1 ? String(phone1) : '',
              phoneNumber2: phone2 ? String(phone2) : '',
              photoUrl: ''
          };
      }).filter(e => e.name && e.code);

      if (newEmployees.length > 0) {
          if(confirm(`تم العثور على ${newEmployees.length} موظف في الملف. هل تريد استبدال قاعدة البيانات الحالية بهذه القائمة؟`)) {
              setEmployees(newEmployees);
              alert('تم استيراد البيانات بنجاح!');
          }
      } else {
          alert('لم يتم العثور على بيانات صالحة. تأكد من ترتيب الأعمدة: الاسم، الكود، الوظيفة، الرصيد، ت.التعيين، ت.الميلاد');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleImportDaily = (e: React.ChangeEvent<HTMLInputElement>) => {
     const file = e.target.files?.[0];
     if (!file) return;
     const reader = new FileReader();
     reader.onload = (evt) => {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
        
        let count = 0;
        const updates: Record<string, string> = {};

        data.forEach(row => {
            const code = String(row[0]);
            const statusRaw = String(row[1]);
            const emp = employees.find(e => e.code === code);
            if (emp) {
                 const status = getNormalizedStatus(statusRaw);
                 updates[emp.id] = status;
                 count++;
            }
        });

        if (count > 0) {
            const dayStr = prompt('أدخل رقم اليوم (1-31) لتسجيل الحضور له:', '1');
            if(dayStr) {
                const day = parseInt(dayStr);
                const year = currentDate.getFullYear();
                const month = currentDate.getMonth();
                const targetDateKey = `${year}-${(month + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
                
                setAttendanceData(prev => {
                    const newData = { ...prev };
                    Object.entries(updates).forEach(([empId, status]) => {
                        newData[empId] = { ...(newData[empId] || {}), [targetDateKey]: status };
                    });
                    return newData;
                });
                alert(`تم استيراد ${count} سجل لليوم ${targetDateKey}`);
            }
        } else {
            alert('لم يتم العثور على أكواد موظفين مطابقة.');
        }
     };
     reader.readAsBinaryString(file);
  };

  // --- STATS LOGIC ---
  const getYearlyStats = (emp: Employee) => {
    const stats = { 
      workAndMissions: 0, 
      allowances: 0, 
      holidayAllowances: 0, 
      annualUsed: 0, 
      annualRemaining: emp.annualBalance || 21,
      sick: 0,
      injury: 0, 
      absent: 0, 
      absentWithPerm: 0
    };
    
    if (attendanceData[emp.id]) {
        Object.values(attendanceData[emp.id]).forEach(rawStatus => {
            const status = getNormalizedStatus(rawStatus);
            
            if (status === 'work' || status.startsWith('mission')) stats.workAndMissions++;
            else if (status === 'holiday_allowance') stats.holidayAllowances++;
            else if (status.endsWith('_allowance') || status === 'rest') stats.allowances++;
            else if (status === 'annual') stats.annualUsed++;
            else if (status === 'sick') stats.sick++;
            else if (status === 'injury') stats.injury++;
            else if (status === 'absent') stats.absent++;
            else if (status === 'absent_with_perm') stats.absentWithPerm++;
        });
    }

    stats.annualRemaining = Math.max(0, (emp.annualBalance || 21) - stats.annualUsed);
    return stats;
  };

  const getHolidayStats = (emp: Employee) => {
    let credit = 0;
    let used = 0;
    holidays.forEach(h => {
        const status = getNormalizedStatus(attendanceData[emp.id]?.[h.date]);
        if (status === 'work' || status.startsWith('mission')) {
            credit += 2;
        }
    });
    if (attendanceData[emp.id]) {
        Object.values(attendanceData[emp.id]).forEach(rawStatus => {
            if (getNormalizedStatus(rawStatus) === 'holiday_allowance') {
                used++;
            }
        });
    }
    return { credit, used, remaining: credit - used };
  };

  const getMonthlyStats = (emp: Employee) => {
      const months = [
          'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
          'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
      ];
      
      const stats = months.map((name, index) => {
          const monthIndex = index;
          // Updated stats to match dashboard grouping
          let work = 0; // work + missions
          let allowances = 0; // rest + other allowances
          let holiday = 0;
          let annual = 0;
          let sick = 0;
          let injury = 0;
          let absent = 0;
          let absentPerm = 0;
          let penalties = 0;

          // Iterate all days in this month
          const year = 2026;
          const daysInM = new Date(year, monthIndex + 1, 0).getDate();
          
          for (let d = 1; d <= daysInM; d++) {
              const dateKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const raw = attendanceData[emp.id]?.[dateKey];
              const status = getNormalizedStatus(raw);

              if (status === 'work' || status.startsWith('mission')) work++;
              else if (status === 'annual') annual++;
              else if (status === 'sick') sick++;
              else if (status === 'injury') injury++;
              else if (status === 'holiday_allowance') holiday++;
              else if (status.endsWith('_allowance') || status === 'rest') allowances++;
              else if (status === 'absent') absent++;
              else if (status === 'absent_with_perm') absentPerm++;
          }

          // Penalties for this month
          if (penaltiesData[emp.id]) {
              penalties = penaltiesData[emp.id].filter(p => {
                  const parts = p.date.split(/[-/]/);
                  let pMonth = -1;
                  if (parts.length === 3) {
                      if (parts[0].length === 4) pMonth = parseInt(parts[1]) - 1; 
                      else pMonth = parseInt(parts[1]) - 1; 
                  }
                  return pMonth === monthIndex;
              }).length;
          }

          return { name, work, allowances, holiday, annual, sick, injury, absent, penalties, absentPerm };
      });
      return stats;
  };

  // --- EXPORT FUNCTIONS ---
  const exportFullYearAttendance = () => {
    const days: { date: Date, key: string }[] = [];
    const start = new Date(2026, 0, 1);
    const end = new Date(2026, 11, 31);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        days.push({ date: new Date(d), key: d.toISOString().split('T')[0] });
    }
    const header = [
        'الكود', 'الاسم', 'الوظيفة', 'القسم', 'عدد الجزاءات', 'تمام (منتظم)', 'بدلات وراحة', 'بدل عيد', 
        'سنوي مستخدم', 'سنوي متبقي', 'مرضي', 'إصابة', 'غياب', 'غياب بإذن',
        ...days.map(d => `${d.date.getDate()}/${d.date.getMonth()+1}`)
    ];
    const rows = [header];
    filteredEmployees.forEach(emp => {
        const stats = getYearlyStats(emp);
        const penaltyCount = penaltiesData[emp.id]?.length || 0;
        const row = [
            emp.code, emp.name, emp.jobTitle, emp.category, penaltyCount,
            stats.workAndMissions, stats.allowances, stats.holidayAllowances, stats.annualUsed, stats.annualRemaining,
            stats.sick, stats.injury, stats.absent, stats.absentWithPerm,
            ...days.map(d => {
                const raw = attendanceData[emp.id]?.[d.key];
                return raw ? getStatusLabel(getNormalizedStatus(raw)) : '';
            })
        ];
        rows.push(row as any);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "سجل الحضور 2026");
    XLSX.writeFile(wb, "سجل_التمام_السنوي_2026.xlsx");
  };

  const exportEmployees = () => {
    const data = filteredEmployees.map(e => ({
        'الكود': e.code, 'الاسم': e.name, 'الوظيفة': e.jobTitle, 'القطاع': e.category,
        'تاريخ الميلاد': e.birthDate, 'السن': calculateAge(e.birthDate),
        'تاريخ التعيين': e.hireDate, 'مدة الخدمة': calculateServiceYears(e.hireDate),
        'المتبقي على المعاش': calculateRetirementRemaining(e.birthDate),
        'رصيد السنوي': e.annualBalance,
        'رقم الهاتف 1': e.phoneNumber, 'رقم الهاتف 2': e.phoneNumber2
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "بيانات الموظفين");
    XLSX.writeFile(wb, "الموظفين.xlsx");
  };

  const exportHolidays = () => {
    const header = ['الكود', 'الاسم', 'اجمالي المستحق', 'مستنفذ', 'متبقي', ...holidays.map(h => `${h.name} (${h.date})`)];
    const rows = [header];
    filteredEmployees.forEach(emp => {
        const hStats = getHolidayStats(emp);
        const row = [
            emp.code, emp.name, hStats.credit, hStats.used, hStats.remaining,
            ...holidays.map(h => {
                const s = getNormalizedStatus(attendanceData[emp.id]?.[h.date]);
                if (s === 'work' || s.startsWith('mission')) return 'عمل (2 يوم)';
                return '-';
            }),
        ];
        rows.push(row as any);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "الأعياد");
    XLSX.writeFile(wb, "رصيد_الأعياد_2026.xlsx");
  };

  const exportPenalties = () => {
      const rows = [['الكود', 'الاسم', 'التاريخ', 'قيمة الجزاء', 'السبب']];
      filteredEmployees.forEach(emp => {
          const empPenalties = penaltiesData[emp.id] || [];
          empPenalties.forEach(p => rows.push([emp.code, emp.name, p.date, p.amount, p.reason]));
      });
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "الجزاءات");
      XLSX.writeFile(wb, "الجزاءات.xlsx");
  };

  // --- HOLIDAY MANAGEMENT ---
  const handleUpdateHoliday = (index: number, field: keyof Holiday, value: string) => {
    const newHolidays = [...holidays];
    newHolidays[index] = { ...newHolidays[index], [field]: value };
    setHolidays(newHolidays);
  };
  const handleAddHoliday = () => setHolidays([...holidays, { name: 'مناسبة جديدة', date: '2026-01-01' }]);
  const handleDeleteHoliday = (index: number) => {
    if (window.confirm('هل أنت متأكد من حذف هذه المناسبة؟')) {
        setHolidays(holidays.filter((_, i) => i !== index));
    }
  };

  // --- PENALTY ACTIONS ---
  const addPenalty = () => {
      if (!pEmpId || !pDate || !pAmount) return;
      const newRecord: PenaltyRecord = { id: Date.now().toString(), date: pDate, reason: pReason, amount: pAmount };
      setPenaltiesData(prev => ({ ...prev, [pEmpId]: [...(prev[pEmpId] || []), newRecord] }));
      setPReason(''); setPAmount('');
      alert('تم تسجيل الجزاء بنجاح');
  };
  const removePenalty = (empId: string, pId: string) => {
      setPenaltiesData(prev => ({ ...prev, [empId]: prev[empId].filter(p => p.id !== pId) }));
  };

  // --- RENDERERS ---

  const renderEmployeeDetailView = () => {
      if (!selectedEmployee) return null;
      const emp = selectedEmployee;
      const monthlyStats = getMonthlyStats(emp);
      
      const totalStats = monthlyStats.reduce((acc, curr) => ({
          work: acc.work + curr.work,
          allowances: acc.allowances + curr.allowances,
          holiday: acc.holiday + curr.holiday,
          annual: acc.annual + curr.annual,
          sick: acc.sick + curr.sick,
          injury: acc.injury + curr.injury,
          absent: acc.absent + curr.absent,
          penalties: acc.penalties + curr.penalties,
          absentPerm: acc.absentPerm + curr.absentPerm
      }), { work: 0, allowances: 0, holiday: 0, annual: 0, sick: 0, injury: 0, absent: 0, penalties: 0, absentPerm: 0 });

      return (
          <div className="flex-1 overflow-auto p-6 bg-slate-100">
              <div className="max-w-7xl mx-auto space-y-6">
                  {/* Header Card */}
                  <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 relative overflow-hidden">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
                          <div className="flex-1 text-right">
                              <h1 className="text-4xl font-black text-slate-800 mb-2">{emp.name}</h1>
                              <div className="flex flex-wrap gap-3 items-center mb-6">
                                  <span className="bg-blue-50 text-blue-700 px-4 py-1.5 rounded-xl text-lg font-bold flex items-center gap-2"><Briefcase className="w-5 h-5" /> {emp.jobTitle}</span>
                                  <span className="bg-slate-100 text-slate-700 px-4 py-1.5 rounded-xl text-lg font-bold font-mono">#{emp.code}</span>
                                  {emp.phoneNumber && <span className="bg-green-50 text-green-700 px-4 py-1.5 rounded-xl text-lg font-bold flex items-center gap-2"><Phone className="w-5 h-5" /> {emp.phoneNumber}</span>}
                              </div>

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-12 gap-y-8 text-base">
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">تاريخ الميلاد</p>
                                      <p className="font-black text-slate-800 text-2xl">{emp.birthDate || '-'}</p>
                                  </div>
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">السن</p>
                                      <p className="font-black text-slate-800 text-2xl">{calculateAge(emp.birthDate)} سنة</p>
                                  </div>
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">تاريخ التعيين</p>
                                      <p className="font-black text-slate-800 text-2xl">{emp.hireDate || '-'}</p>
                                  </div>
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">مدة الخدمة</p>
                                      <p className="font-black text-slate-800 text-2xl">{calculateServiceYears(emp.hireDate)} سنة</p>
                                  </div>
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">المتبقي للتقاعد</p>
                                      <p className="font-black text-slate-800 text-2xl">{calculateRetirementRemaining(emp.birthDate)}</p>
                                  </div>
                                  <div>
                                      <p className="text-slate-400 font-bold mb-1">القطاع</p>
                                      <p className="font-black text-slate-800 text-2xl">{emp.category}</p>
                                  </div>
                              </div>
                          </div>
                          
                          <div className="flex flex-col items-center gap-4">
                              <div className="w-40 h-40 rounded-full bg-slate-200 border-8 border-white shadow-xl overflow-hidden relative">
                                  {emp.photoUrl ? (
                                      <img src={emp.photoUrl} alt={emp.name} className="w-full h-full object-cover" />
                                  ) : (
                                      <UserCircle className="w-full h-full text-slate-400" />
                                  )}
                              </div>
                              <button onClick={() => openEditModal(emp)} className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-8 py-3 rounded-xl font-bold transition-colors w-full text-lg shadow-sm">
                                  تعديل البيانات
                              </button>
                          </div>
                      </div>
                  </div>

                  {/* Summary Table Card */}
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                      <div className="p-6 border-b bg-slate-50">
                          <h3 className="text-2xl font-black text-slate-800">ملخص الحضور السنوي لعام 2026</h3>
                      </div>
                      <div className="overflow-x-auto">
                          <table className="w-full text-right border-collapse">
                              <thead>
                                  <tr className="bg-slate-100 text-slate-600 text-base font-black h-14">
                                      <th className="p-4 border-b">الشهر</th>
                                      <th className="p-4 border-b text-center bg-emerald-700 text-white min-w-[100px]">تمام</th>
                                      <th className="p-4 border-b text-center bg-blue-700 text-white min-w-[120px]">بدلات وراحة</th>
                                      <th className="p-4 border-b text-center bg-indigo-700 text-white min-w-[100px]">بدل عيد</th>
                                      <th className="p-4 border-b text-center bg-yellow-600 text-white min-w-[100px]">سنوي</th>
                                      <th className="p-4 border-b text-center bg-slate-800 text-white min-w-[100px]">مرضي</th>
                                      <th className="p-4 border-b text-center bg-rose-900 text-white min-w-[100px]">إصابة</th>
                                      <th className="p-4 border-b text-center bg-red-700 text-white min-w-[100px]">غياب</th>
                                      <th className="p-4 border-b text-center bg-red-700 text-white min-w-[80px]">جزاء</th>
                                      <th className="p-4 border-b text-center bg-orange-700 text-white min-w-[120px]">غياب باذن</th>
                                  </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-lg font-bold text-slate-800">
                                  {monthlyStats.map((stat, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50 transition-colors h-14">
                                          <td className="p-4 font-black bg-slate-50 text-slate-600">{stat.name}</td>
                                          <td className="p-4 text-center bg-emerald-50 text-emerald-800 border-l border-white">{stat.work || '-'}</td>
                                          <td className="p-4 text-center bg-blue-50 text-blue-800 border-l border-white">{stat.allowances || '-'}</td>
                                          <td className="p-4 text-center bg-indigo-50 text-indigo-800 border-l border-white">{stat.holiday || '-'}</td>
                                          <td className="p-4 text-center bg-yellow-50 text-yellow-800 border-l border-white">{stat.annual || '-'}</td>
                                          <td className="p-4 text-center bg-slate-100 text-slate-800 border-l border-white">{stat.sick || '-'}</td>
                                          <td className="p-4 text-center bg-rose-50 text-rose-900 border-l border-white">{stat.injury || '-'}</td>
                                          <td className="p-4 text-center bg-red-50 text-red-700 border-l border-white">{stat.absent || '-'}</td>
                                          <td className="p-4 text-center bg-red-50 text-red-700 border-l border-white">{stat.penalties || '-'}</td>
                                          <td className="p-4 text-center bg-orange-50 text-orange-800 border-l border-white">{stat.absentPerm || '-'}</td>
                                      </tr>
                                  ))}
                                  <tr className="bg-slate-800 text-white h-16 text-xl">
                                      <td className="p-4 font-black border-t-4 border-slate-600">الإجمالي</td>
                                      <td className="p-4 text-center font-black bg-emerald-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.work}</td>
                                      <td className="p-4 text-center font-black bg-blue-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.allowances}</td>
                                      <td className="p-4 text-center font-black bg-indigo-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.holiday}</td>
                                      <td className="p-4 text-center font-black bg-yellow-700 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.annual}</td>
                                      <td className="p-4 text-center font-black bg-slate-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.sick}</td>
                                      <td className="p-4 text-center font-black bg-rose-950 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.injury}</td>
                                      <td className="p-4 text-center font-black bg-red-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.absent}</td>
                                      <td className="p-4 text-center font-black bg-red-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.penalties}</td>
                                      <td className="p-4 text-center font-black bg-orange-900 border-t-4 border-slate-600 border-l border-slate-700">{totalStats.absentPerm}</td>
                                  </tr>
                              </tbody>
                          </table>
                      </div>
                  </div>
              </div>
          </div>
      );
  };

  const renderAttendanceView = () => (
    <div className="flex-1 overflow-auto custom-scrollbar relative">
      <datalist id="status-options">
          {STATUS_OPTIONS.map(o => <option key={o.value} value={o.label} />)}
      </datalist>
      <table className="min-w-full border-separate border-spacing-0 bg-white text-right">
        <thead className="sticky top-0 z-40 bg-slate-500 text-white shadow-sm">
          <tr className="text-base font-black h-20 uppercase">
            <th className="sticky right-0 z-50 bg-slate-500 p-2 border-b border-gray-400 w-12 min-w-[48px] text-center">#</th>
            <th className="sticky right-12 z-50 bg-slate-500 p-2 border-b border-gray-400 min-w-[320px] max-w-[320px] sticky-name-shadow text-right">اسم السائق</th>
            <th className="p-2 border-b border-gray-400 bg-slate-600 text-center w-28 min-w-[112px]">الكود</th>
            <th className="p-2 border-b border-gray-400 bg-slate-600 text-center w-32 min-w-[128px]">الوظيفة</th>
            
            {showSummary && (
              <>
                <th className="p-2 border-b border-gray-400 bg-emerald-700 text-white text-center w-16 min-w-[64px]">تمام</th>
                <th className="p-2 border-b border-gray-400 bg-blue-700 text-white text-center w-20 min-w-[80px]">بدلات و راحة</th>
                <th className="p-2 border-b border-gray-400 bg-indigo-700 text-white text-center w-16 min-w-[64px]">بدل عيد</th>
                <th className="p-2 border-b border-gray-400 bg-yellow-600 text-white text-center w-16 min-w-[64px]">سنوي</th>
                <th className="p-2 border-b border-gray-400 bg-emerald-600 text-white text-center w-16 min-w-[64px]">متبقي</th>
                <th className="p-2 border-b border-gray-400 bg-slate-800 text-white text-center w-16 min-w-[64px]">مرضي</th>
                <th className="p-2 border-b border-gray-400 bg-rose-900 text-white text-center w-16 min-w-[64px]">إصابة</th>
                <th className="p-2 border-b border-gray-400 bg-red-700 text-white text-center w-16 min-w-[64px]">غياب</th>
                <th className="p-2 border-b border-gray-400 bg-red-700 text-white text-center w-12 min-w-[48px]" title="عدد الجزاءات">جزاء</th>
                <th className="p-2 border-b border-gray-400 bg-orange-700 text-white text-center w-20 min-w-[80px]">غياب باذن</th>
              </>
            )}

            {daysInMonth.map(d => (
              <th 
                  key={d.dateKey} 
                  className={`min-w-[100px] border-b border-gray-400 text-center border-l border-gray-400 relative group
                  ${d.isHoliday ? 'bg-indigo-600 text-white' : d.isFriday ? 'bg-red-800' : ''}`}
              >
                {d.isHoliday && (
                    <div className="absolute top-1 left-0 right-0 text-[10px] font-medium bg-indigo-700 py-0.5 px-1 truncate leading-tight">
                        {d.holidayName}
                    </div>
                )}
                <div className={`flex flex-col items-center justify-center h-full ${d.isHoliday ? 'pt-4' : ''}`}>
                    <div className="text-sm opacity-70 mb-1">{d.dayName}</div>
                    <div className="text-2xl font-black">{d.dayNumber}</div>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-300">
          {filteredEmployees.map((emp, idx) => {
            const s = getYearlyStats(emp);
            const penaltyCount = penaltiesData[emp.id]?.length || 0;
            const rowClass = emp.jobTitle.includes('مشرف') ? "bg-slate-100 hover:bg-slate-200" : "hover:bg-blue-50/50";
            const stickyBg = emp.jobTitle.includes('مشرف') ? "bg-slate-200" : "bg-white";

            return (
              <tr key={emp.id} className={`${rowClass} group transition-colors`}>
                <td className={`sticky right-0 z-30 ${stickyBg} p-3 text-center text-slate-500 font-mono text-base border-b border-gray-300`}>{idx + 1}</td>
                <td className={`sticky right-12 z-30 ${stickyBg} p-3 border-b border-gray-300 sticky-name-shadow min-w-[320px] max-w-[320px]`}>
                    <button onClick={() => setSelectedEmployee(emp)} className="font-bold text-slate-800 truncate text-lg text-right w-full hover:text-blue-600 hover:underline">{emp.name}</button>
                </td>
                <td className={`p-3 text-center border-b border-gray-300 font-mono font-black text-slate-500 text-base ${stickyBg}`}>{emp.code}</td>
                <td className={`p-3 text-center border-b border-gray-300 text-base font-bold text-slate-600 ${stickyBg}`}>{emp.jobTitle}</td>
                
                {showSummary && (
                  <>
                    <td className="p-2 text-center border-b border-gray-300 bg-emerald-50 text-emerald-700 font-black text-base">{s.workAndMissions}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-blue-50 text-blue-700 font-black text-base">{s.allowances}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-indigo-50 text-indigo-700 font-black text-base">{s.holidayAllowances}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-yellow-50 text-yellow-800 font-black text-base">{s.annualUsed}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-emerald-100 text-emerald-900 font-black text-base">{s.annualRemaining}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-slate-100 text-slate-700 font-black text-base">{s.sick}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-rose-50 text-rose-900 font-black text-base">{s.injury}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-red-50 text-red-700 font-black text-base">{s.absent}</td>
                    <td className={`p-2 text-center border-b border-gray-300 bg-red-50 text-red-700 font-black text-base`}>{penaltyCount > 0 ? penaltyCount : '-'}</td>
                    <td className="p-2 text-center border-b border-gray-300 bg-orange-50 text-orange-700 font-black text-base">{s.absentWithPerm}</td>
                  </>
                )}

                {daysInMonth.map(d => {
                  const status = getStatus(emp.id, d.dateKey);
                  const isEditing = editingCell?.empId === emp.id && editingCell?.dateKey === d.dateKey;
                  const colBg = d.isHoliday ? 'bg-indigo-50' : d.isFriday ? 'bg-red-50' : '';

                  return (
                    <td key={d.dateKey} className={`p-0 border-b border-l border-gray-300 h-14 min-w-[100px] ${colBg}`}>
                      {isEditing ? (
                          <input 
                            autoFocus 
                            list="status-options"
                            className="w-full h-full text-center outline-none border-none text-lg font-black bg-white text-slate-900 shadow-inner" 
                            defaultValue={getStatusLabel(status)}
                            onBlur={(e) => {
                              saveStatus(emp.id, d.dateKey, e.target.value);
                            }}
                            onKeyDown={(e) => {
                              if(e.key === 'Enter') e.currentTarget.blur();
                            }}
                          />
                      ) : (
                          <div onClick={() => setEditingCell({ empId: emp.id, dateKey: d.dateKey })} className={`w-full h-full flex items-center justify-center text-lg font-black cursor-pointer transition-all hover:brightness-95 ${getStatusClass(status)}`}>
                            {status === 'rest' ? 'راحة' : getStatusLabel(status)}
                          </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const renderEmployeesView = () => (
      <div className="flex-1 overflow-auto p-6 bg-slate-100">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
             <div className="overflow-auto">
                 <table className="w-full text-right min-w-[1400px]">
                     <thead className="bg-slate-800 text-white text-lg">
                         <tr>
                             <th className="p-5 font-bold">الكود</th>
                             <th className="p-5 font-bold min-w-[200px]">الاسم</th>
                             <th className="p-5 font-bold">الوظيفة</th>
                             <th className="p-5 font-bold">تاريخ الميلاد</th>
                             <th className="p-5 font-bold">السن</th>
                             <th className="p-5 font-bold">تاريخ التعيين</th>
                             <th className="p-5 font-bold">مدة الخدمة</th>
                             <th className="p-5 font-bold">المتبقي على المعاش</th>
                             <th className="p-5 font-bold">رصيد سنوي</th>
                             <th className="p-5 font-bold">رقم الهاتف 1</th>
                             <th className="p-5 font-bold">رقم الهاتف 2</th>
                             <th className="p-5 font-bold">اجراءات</th>
                         </tr>
                     </thead>
                     <tbody className="divide-y divide-slate-100 text-xl font-bold">
                         {filteredEmployees.map(emp => (
                             <tr key={emp.id} className="hover:bg-blue-50 transition-colors text-slate-700">
                                 <td className="p-5 font-mono text-blue-600 text-xl">{emp.code}</td>
                                 <td className="p-5 cursor-pointer hover:text-blue-600 text-xl" onClick={() => setSelectedEmployee(emp)}>{emp.name}</td>
                                 <td className="p-5 text-slate-500 text-lg">{emp.jobTitle}</td>
                                 <td className="p-5 text-lg">{emp.birthDate || '-'}</td>
                                 <td className="p-5 text-slate-600 text-lg">{calculateAge(emp.birthDate)} سنة</td>
                                 <td className="p-5 text-lg">{emp.hireDate || '-'}</td>
                                 <td className="p-5 text-indigo-600 text-lg">{calculateServiceYears(emp.hireDate)} سنة</td>
                                 <td className="p-5 text-orange-600 text-lg">{calculateRetirementRemaining(emp.birthDate)}</td>
                                 <td className="p-5 text-emerald-600 text-2xl">{emp.annualBalance}</td>
                                 <td className="p-5 font-mono text-slate-600 text-lg">{emp.phoneNumber || '-'}</td>
                                 <td className="p-5 font-mono text-slate-600 text-lg">{emp.phoneNumber2 || '-'}</td>
                                 <td className="p-5 flex gap-2">
                                    <button onClick={() => openEditModal(emp)} className="p-2 hover:bg-slate-200 rounded-lg text-blue-600"><Edit className="w-5 h-5" /></button>
                                    <button onClick={() => {
                                        if(confirm('هل أنت متأكد من حذف هذا الموظف؟')) {
                                            setEmployees(prev => prev.filter(e => e.id !== emp.id));
                                        }
                                    }} className="p-2 hover:bg-red-50 rounded-lg text-red-600"><Trash2 className="w-5 h-5" /></button>
                                 </td>
                             </tr>
                         ))}
                     </tbody>
                 </table>
             </div>
          </div>
      </div>
  );

  const renderHolidaysView = () => (
    <div className="flex-1 overflow-auto p-6 bg-slate-100">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full">
           <div className="flex-1 overflow-auto custom-scrollbar">
               <table className="min-w-full text-right border-separate border-spacing-0">
                   <thead className="bg-indigo-900 text-white text-xs sticky top-0 z-20 shadow-md">
                       <tr>
                           <th className="p-3 sticky right-0 bg-indigo-900 z-30 min-w-[320px] max-w-[320px] border-b border-indigo-800">الاسم</th>
                           <th className="p-3 sticky right-[320px] bg-emerald-800 z-30 min-w-[100px] text-center border-b border-indigo-800">اجمالي المستحق</th>
                           <th className="p-3 sticky right-[420px] bg-orange-800 z-30 min-w-[100px] text-center border-b border-indigo-800">مستنفذ</th>
                           <th className="p-3 sticky right-[520px] bg-blue-800 z-30 min-w-[100px] text-center border-b border-indigo-800 shadow-md">متبقي</th>
                           
                           {holidays.map((h, i) => (
                               <th key={i} className="p-2 border-l border-indigo-800 text-center min-w-[140px]">
                                   <div className="font-bold truncate">{h.name}</div>
                                   <div className="opacity-70 text-[10px]">{h.date}</div>
                               </th>
                           ))}
                       </tr>
                   </thead>
                   <tbody className="divide-y divide-slate-100 text-sm">
                       {filteredEmployees.map(emp => {
                           const hStats = getHolidayStats(emp);
                           return (
                               <tr key={emp.id} className="hover:bg-indigo-50 transition-colors group">
                                   <td className="p-3 sticky right-0 bg-white group-hover:bg-indigo-50 font-bold text-slate-800 border-l border-b border-slate-200 z-10">{emp.name}</td>
                                   <td className="p-3 sticky right-[320px] text-center font-black text-emerald-600 bg-emerald-50 border-b border-slate-200 z-10">{hStats.credit}</td>
                                   <td className="p-3 sticky right-[420px] text-center font-black text-orange-600 bg-orange-50 border-b border-slate-200 z-10">{hStats.used}</td>
                                   <td className="p-3 sticky right-[520px] text-center font-black text-blue-600 bg-blue-50 border-b border-slate-200 shadow-md z-10">{hStats.remaining}</td>
                                   
                                   {holidays.map((h, i) => {
                                       const raw = attendanceData[emp.id]?.[h.date];
                                       const s = getNormalizedStatus(raw);
                                       const worked = s === 'work' || s.startsWith('mission');
                                       return (
                                           <td key={i} className={`p-2 text-center border-l border-b border-slate-100 min-w-[140px] ${worked ? 'bg-green-100 text-green-800 font-bold' : 'text-slate-300'}`}>
                                               {worked ? 'عمل (+2)' : '-'}
                                           </td>
                                       );
                                   })}
                               </tr>
                           );
                       })}
                   </tbody>
               </table>
           </div>
        </div>
    </div>
  );

  const renderPenaltiesView = () => (
    <div className="flex-1 overflow-auto p-6 bg-slate-100">
      <div className="max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Form */}
        <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-6 h-fit sticky top-6">
            <h3 className="text-xl font-black text-slate-800 mb-6 pb-4 border-b">تسجيل جزاء جديد</h3>
            <div className="space-y-5">
                <div>
                    <label className="block text-base font-bold text-slate-700 mb-2">الموظف</label>
                    <select value={pEmpId} onChange={(e) => setPEmpId(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base font-bold outline-none focus:ring-2 focus:ring-red-500 transition-all">
                        <option value="">اختر الموظف...</option>
                        {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-base font-bold text-slate-700 mb-2">تاريخ الجزاء</label>
                    <DateInput 
                        value={pDate} 
                        onChange={setPDate} 
                        placeholder="يوم/شهر (مثال 5/6)" 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base font-bold outline-none focus:ring-2 focus:ring-red-500 text-center transition-all" 
                    />
                </div>
                <div>
                    <label className="block text-base font-bold text-slate-700 mb-2">قيمة الخصم (يوم/مبلغ)</label>
                    <input type="text" value={pAmount} onChange={(e) => setPAmount(e.target.value)} placeholder="مثال: 1 يوم أو 500 جنيه" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base font-bold outline-none focus:ring-2 focus:ring-red-500 transition-all" />
                </div>
                <div>
                    <label className="block text-base font-bold text-slate-700 mb-2">سبب الجزاء</label>
                    <textarea value={pReason} onChange={(e) => setPReason(e.target.value)} rows={4} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base font-bold outline-none focus:ring-2 focus:ring-red-500 transition-all resize-none" placeholder="وصف المخالفة..."></textarea>
                </div>
                <button onClick={addPenalty} className="w-full bg-red-600 text-white py-4 rounded-xl font-black text-lg hover:bg-red-700 shadow-lg shadow-red-200 transition-all active:scale-95">
                    حفظ الجزاء
                </button>
            </div>
        </div>

        {/* List */}
        <div className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full min-h-[600px]">
            <div className="flex-1 overflow-auto">
                <table className="w-full text-right">
                    <thead className="bg-slate-800 text-white text-sm font-bold uppercase sticky top-0 z-10">
                        <tr>
                            <th className="p-5 w-1/4">الموظف</th>
                            <th className="p-5 w-1/6">التاريخ</th>
                            <th className="p-5 w-1/6">القيمة</th>
                            <th className="p-5 w-1/3">السبب</th>
                            <th className="p-5 w-20 text-center">حذف</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-base">
                        {employees.flatMap(emp => 
                            (penaltiesData[emp.id] || []).map(p => ({...p, empName: emp.name, empId: emp.id}))
                        ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(p => (
                            <tr key={p.id} className="hover:bg-red-50 transition-colors group">
                                <td className="p-5 font-bold text-slate-800">{p.empName}</td>
                                <td className="p-5 text-slate-600 font-mono font-bold text-lg">{p.date}</td>
                                <td className="p-5 text-red-600 font-black text-lg">{p.amount}</td>
                                <td className="p-5 text-slate-600 font-medium">{p.reason || '-'}</td>
                                <td className="p-5 text-center">
                                    <button onClick={() => removePenalty(p.empId, p.id)} className="p-2 bg-slate-100 text-slate-400 hover:text-white hover:bg-red-600 rounded-lg transition-all">
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {Object.values(penaltiesData).every((arr: any) => arr.length === 0) && (
                            <tr>
                                <td colSpan={5} className="p-12 text-center text-slate-400 font-bold text-lg flex flex-col items-center justify-center gap-4 h-64">
                                    <ShieldCheck className="w-16 h-16 opacity-20" />
                                    لا توجد جزاءات مسجلة حتى الآن
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-50 font-sans" dir="rtl">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col gap-4 shadow-sm z-30 shrink-0">
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-3">
                    <button onClick={() => selectedEmployee ? setSelectedEmployee(null) : onBack()} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                        <ArrowRight className="w-6 h-6 text-slate-600" />
                    </button>
                    <h1 className="text-2xl font-black text-slate-800 tracking-tighter">برنامج التمام 2026</h1>
                </div>
                {activeTab === 'ATTENDANCE' && !selectedEmployee && (
                    <div className="flex items-center gap-4">
                        <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
                            <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))} className="p-2 hover:bg-white rounded-lg shadow-sm text-slate-500"><ChevronRight className="w-5 h-5" /></button>
                            <span className="px-6 font-black text-slate-700 min-w-[150px] text-center text-lg">{currentDate.toLocaleString('ar-EG', { month: 'long', year: 'numeric' })}</span>
                            <button onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))} className="p-2 hover:bg-white rounded-lg shadow-sm text-slate-500"><ChevronLeft className="w-5 h-5" /></button>
                        </div>
                    </div>
                )}
            </div>
        </div>
        
        {!selectedEmployee && (
        <div className="flex items-center justify-between gap-4">
             <div className="flex items-center gap-2 flex-1">
                <div className="relative w-64">
                  <input type="text" placeholder="بحث بالاسم أو الكود..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-10 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all font-bold" />
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
                
                <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none cursor-pointer">
                  <option value="ALL">كل الأقسام</option>
                  <option value="MANAGERS">مديرين و مشرفين</option>
                  <option value="عمال غسيل">عمال غسيل</option>
                  <option value="جروسري">جروسري</option>
                  <option value="فريش">فريش</option>
                  <option value="اتوبيسات">اتوبيسات</option>
                </select>

                <div className="h-8 w-px bg-slate-200 mx-2"></div>

                {activeTab === 'ATTENDANCE' && (
                    <button onClick={() => setShowSummary(!showSummary)} className={`px-4 py-2.5 rounded-xl font-bold transition-all flex items-center gap-2 text-sm ${showSummary ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                        <LayoutGrid className="w-4 h-4" />
                        <span>{showSummary ? 'إخفاء الملخص' : 'إظهار الملخص'}</span>
                    </button>
                )}

                <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                    <button onClick={() => setActiveTab('ATTENDANCE')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'ATTENDANCE' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>الحضور اليومي</button>
                    <button onClick={() => setActiveTab('HOLIDAYS')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'HOLIDAYS' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>رصيد الأعياد</button>
                    <button onClick={() => setActiveTab('PENALTIES')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'PENALTIES' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>الجزاءات</button>
                    <button onClick={() => setActiveTab('EMPLOYEES')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'EMPLOYEES' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>بيانات الموظفين</button>
                </div>
             </div>

             <div className="flex items-center gap-2">
                {activeTab === 'HOLIDAYS' && (
                    <button onClick={() => setIsHolidayModalOpen(true)} className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 font-bold transition-all text-sm shadow-sm">
                       <Settings className="w-4 h-4" /> إدارة الأعياد
                    </button>
                )}
                
                <button onClick={openAddModal} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold transition-all shadow-sm text-sm">
                    <Plus className="w-4 h-4" />
                    <span>إضافة سائق</span>
                </button>
                
                <button onClick={activeTab === 'HOLIDAYS' ? exportHolidays : activeTab === 'EMPLOYEES' ? exportEmployees : activeTab === 'PENALTIES' ? exportPenalties : exportFullYearAttendance} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-sm text-sm">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>تصدير Excel</span>
                </button>
                
                <label className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 font-bold transition-all shadow-sm text-sm cursor-pointer">
                    <UploadCloud className="w-4 h-4" />
                    <span>{activeTab === 'EMPLOYEES' ? 'استيراد موظفين' : 'استيراد يومية'}</span>
                    <input type="file" accept=".xlsx, .xls" onChange={activeTab === 'EMPLOYEES' ? handleImportEmployees : handleImportDaily} className="hidden" />
                </label>
             </div>
        </div>
        )}
      </header>

      {selectedEmployee ? renderEmployeeDetailView() : (
          <>
             {activeTab === 'ATTENDANCE' && renderAttendanceView()}
             {activeTab === 'EMPLOYEES' && renderEmployeesView()}
             {activeTab === 'HOLIDAYS' && renderHolidaysView()}
             {activeTab === 'PENALTIES' && renderPenaltiesView()}
          </>
      )}

      {/* Holiday Management Modal */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-md">
           <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-6 py-4 bg-indigo-900 text-white flex justify-between items-center">
                 <h3 className="text-xl font-black">إدارة قائمة الأعياد والمناسبات 2026</h3>
                 <button onClick={() => setIsHolidayModalOpen(false)}><X className="w-6 h-6 hover:text-red-300" /></button>
              </div>
              <div className="p-6 flex-1 overflow-y-auto">
                 <div className="space-y-3">
                    {holidays.map((h, i) => (
                       <div key={i} className="flex gap-2 items-center bg-slate-50 p-2 rounded-xl border">
                          <span className="bg-indigo-100 text-indigo-700 font-bold px-3 py-1 rounded-lg text-sm">#{i+1}</span>
                          <input type="text" value={h.name} onChange={(e) => handleUpdateHoliday(i, 'name', e.target.value)} className="flex-1 bg-white border rounded-lg px-3 py-2 text-sm font-bold" placeholder="اسم المناسبة" />
                          <input type="date" value={h.date} onChange={(e) => handleUpdateHoliday(i, 'date', e.target.value)} className="bg-white border rounded-lg px-3 py-2 text-sm font-bold" />
                          <button onClick={() => handleDeleteHoliday(i)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 className="w-5 h-5" /></button>
                       </div>
                    ))}
                 </div>
                 <button onClick={handleAddHoliday} className="mt-4 w-full py-3 border-2 border-dashed border-indigo-200 text-indigo-600 rounded-xl hover:bg-indigo-50 font-bold flex items-center justify-center gap-2">
                    <Plus className="w-5 h-5" /> إضافة مناسبة جديدة
                 </button>
              </div>
              <div className="p-4 bg-slate-50 border-t flex justify-end">
                 <button onClick={() => setIsHolidayModalOpen(false)} className="px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700">حفظ وإغلاق</button>
              </div>
           </div>
        </div>
      )}

      {/* Employee Management Modal - Re-Designed */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/80 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="px-8 py-5 bg-[#1e293b] text-white flex justify-between items-center shrink-0">
                     <button onClick={() => setIsModalOpen(false)}><X className="w-6 h-6 text-slate-400 hover:text-white" /></button>
                     <h3 className="text-xl font-bold">{modalMode === 'ADD' ? 'إضافة سائق جديد' : 'تعديل بيانات الموظف'}</h3>
                </div>

                <div className="p-8 flex-1 overflow-y-auto">
                     {/* Photo */}
                     <div className="flex flex-col items-center mb-8">
                         <div className="relative">
                             <div className="w-32 h-32 rounded-3xl bg-slate-100 flex items-center justify-center border-2 border-dashed border-slate-300 overflow-hidden">
                                 {form.photoUrl ? <img src={form.photoUrl} className="w-full h-full object-cover" /> : <User className="w-12 h-12 text-slate-300" />}
                             </div>
                             <label className="absolute -bottom-2 -right-2 bg-blue-600 text-white p-2 rounded-xl cursor-pointer hover:bg-blue-700 shadow-lg border-2 border-white">
                                 <Camera className="w-5 h-5" />
                                 <input type="file" className="hidden" accept="image/*" onChange={handlePhotoSelect} />
                             </label>
                         </div>
                         <span className="text-sm text-slate-400 font-bold mt-3">صورة السائق</span>
                     </div>

                     {/* Form Fields */}
                     <div className="space-y-5">
                         <div>
                             <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">الاسم الكامل</label>
                             <input type="text" value={form.name || ''} onChange={(e) => setForm({...form, name: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-right" placeholder="الاسم رباعي" />
                         </div>
                         
                         <div className="grid grid-cols-2 gap-5">
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">الكود</label>
                                 <input type="text" value={form.code || ''} onChange={(e) => setForm({...form, code: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center font-mono" placeholder="100xxxxx" />
                             </div>
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">رصيد السنوي</label>
                                 <input type="number" value={form.annualBalance || ''} onChange={(e) => setForm({...form, annualBalance: Number(e.target.value)})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center" placeholder="21" />
                             </div>
                         </div>

                         <div className="grid grid-cols-2 gap-5">
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">الوظيفة</label>
                                 <input type="text" value={form.jobTitle || ''} onChange={(e) => setForm({...form, jobTitle: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all" placeholder="سائق..." />
                             </div>
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">القطاع</label>
                                 <select value={form.category || 'الحركة'} onChange={(e) => setForm({...form, category: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all">
                                    <option value="الحركة">الحركة</option>
                                    <option value="مركبات">مركبات</option>
                                    <option value="عمال غسيل">عمال غسيل</option>
                                    <option value="جروسري">جروسري</option>
                                    <option value="فريش">فريش</option>
                                    <option value="اتوبيسات">اتوبيسات</option>
                                 </select>
                             </div>
                         </div>

                         <div className="grid grid-cols-2 gap-5">
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">رقم الهاتف 1</label>
                                 <input type="text" value={form.phoneNumber || ''} onChange={(e) => setForm({...form, phoneNumber: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center font-mono" placeholder="012..." />
                             </div>
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">رقم الهاتف 2</label>
                                 <input type="text" value={form.phoneNumber2 || ''} onChange={(e) => setForm({...form, phoneNumber2: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center font-mono" placeholder="010..." />
                             </div>
                         </div>

                         <div className="grid grid-cols-2 gap-5">
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">تاريخ الميلاد</label>
                                 <input type="date" value={form.birthDate || ''} onChange={(e) => setForm({...form, birthDate: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center" />
                             </div>
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 mb-1.5 mr-1">تاريخ التعيين</label>
                                 <input type="date" value={form.hireDate || ''} onChange={(e) => setForm({...form, hireDate: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-center" />
                             </div>
                         </div>
                     </div>
                </div>
                
                {/* Footer */}
                <div className="p-6 border-t border-slate-100 flex items-center justify-between bg-slate-50">
                     <button onClick={() => setIsModalOpen(false)} className="text-slate-500 font-bold hover:text-slate-700 px-4">إلغاء</button>
                     <button onClick={handleSaveEmployee} className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all">حفظ البيانات</button>
                </div>
            </div>
        </div>
      )}

      <footer className="bg-white border-t p-4 text-center text-slate-400 font-bold text-sm">
         © 2026 نظام أبو عمر المتكامل • جميع الحقوق محفوظة لـ أشرف شريف قنديل
      </footer>
    </div>
  );
};

export default AttendanceApp;
