/**
 * RN-TECH Structured Website Course Catalog
 * Extracted from courses.html so admin import does not rely on fragile DOM scraping.
 */

import { courseStatusService } from './courseStatusService.js';

export const DEFAULT_INSTRUCTOR_NAME = 'Reyaz Jalal';

export function isLegacyDefaultInstructor(value) {
    if (value === null || value === undefined) return true;
    const trimmed = String(value).trim().toLowerCase();
    return trimmed === '' || trimmed === 'admin' || trimmed === 'unassigned';
}

export function resolveCourseInstructor(value) {
    return isLegacyDefaultInstructor(value) ? DEFAULT_INSTRUCTOR_NAME : String(value).trim();
}

export const WEBSITE_COURSE_CATALOG = Object.freeze(
    [
    {
        "course_code": "BC014",
        "course_name": "MICROSOFT WORD",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "1800",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Microsoft Word",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC011",
        "course_name": "MICROSOFT EXCEL",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "3000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Microsoft Excel",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC013",
        "course_name": "MICROSOFT POWERPOINT",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "1200",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Microsoft PowerPoint",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC016",
        "course_name": "ADOBE PHOTOSHOP",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "1800",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Adobe Photoshop",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC015",
        "course_name": "ADOBE PAGE MAKER",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "1000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Adobe PageMaker",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC008",
        "course_name": "INTERNET",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "2000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Internet and Email"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC018",
        "course_name": "TALLY ERP 9",
        "course_category": "Basic Course",
        "duration": "02 Months",
        "fees": "3000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Inventory Management",
            "Account Management",
            "Features and Configuration",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC009",
        "course_name": "MARG ERP",
        "course_category": "Basic Course",
        "duration": "02 Months",
        "fees": "3500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Inventory Management",
            "Account Management",
            "Features and Configuration",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BC004",
        "course_name": "COREL DRAW",
        "course_category": "Basic Course",
        "duration": "01 Months",
        "fees": "3000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "CorelDRAW",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "MS-OFFICE",
        "course_name": "MICROSOFT OFFICE",
        "course_category": "Basic Course",
        "duration": "04 Months",
        "fees": "4000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Microsoft Word",
            "Microsoft Excel",
            "Microsoft PowerPoint",
            "Microsoft Outlook & Microsoft Access",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CTP",
        "course_name": "CERTIFICATE IN TALLY PRIME",
        "course_category": "Basic Course",
        "duration": "02 Months",
        "fees": "3500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Basic Tally",
            "Inventory Management",
            "Account Management",
            "Features and Configuration",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CBC",
        "course_name": "CERTIFICATE IN BASIC COMPUTER",
        "course_category": "Certificate Course",
        "duration": "03 Months",
        "fees": "3500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Internet and Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCFA",
        "course_name": "CERTIFICATE IN COMPUTER FINANCIAL ACCOUNTING",
        "course_category": "Certificate Course",
        "duration": "04 Months",
        "fees": "5000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Microsoft Excel",
            "Tally ERP 9",
            "Internet and Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CFA",
        "course_name": "CERTIFICATE IN FINANCIAL ACCOUNTING",
        "course_category": "Certificate Course",
        "duration": "04 Months",
        "fees": "5000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Microsoft Excel",
            "Tally ERP 9",
            "Internet and Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DCA",
        "course_name": "DIPLOMA IN COMPUTER APPLICATION",
        "course_category": "Certificate Course",
        "duration": "06 Months",
        "fees": "6500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Microsoft Word",
            "Microsoft Excel",
            "Microsoft PowerPoint",
            "Tally ERP 9",
            "Internet & Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DFA",
        "course_name": "DIPLOMA IN FINANCIAL ACCOUNTING",
        "course_category": "Certificate Course",
        "duration": "09 Months",
        "fees": "9000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Microsoft Word",
            "Microsoft Excel",
            "Microsoft PowerPoint",
            "Microsoft Outlook & Access",
            "Tally with GST",
            "Internet & Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DOA",
        "course_name": "DIPLOMA IN OFFICE AUTOMATION",
        "course_category": "Certificate Course",
        "duration": "04 Months",
        "fees": "5000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Microsoft Word",
            "Microsoft Excel",
            "Microsoft PowerPoint",
            "Internet and Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DTP",
        "course_name": "DIPLOMA IN DESKTOP PUBLISHING",
        "course_category": "Certificate Course",
        "duration": "06 Months",
        "fees": "6000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental",
            "Windows Operating System",
            "Adobe Photoshop",
            "Adobe PageMaker",
            "CorelDRAW",
            "Internet and Email",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CC001",
        "course_name": "MS-OFFICE",
        "course_category": "Certificate Course",
        "duration": "03 Months",
        "fees": "5500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Microsoft Word",
            "Microsoft Excel",
            "Microsoft PowerPoint",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "ADCA",
        "course_name": "ADVANCE DIPLOMA IN COMPUTER APPLICATION",
        "course_category": "Diploma Course",
        "duration": "12 Months",
        "fees": "12000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental and Basic Computer",
            "Windows Operating System",
            "Microsoft Office",
            "Tally ERP 9",
            "Adobe Photoshop",
            "PageMaker & CorelDRAW",
            "Internet & E-Mail",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "PGDCA",
        "course_name": "POST GRADUATE IN DIPLOMA IN COMPUTER APPLICATION",
        "course_category": "Diploma Course",
        "duration": "18 Months",
        "fees": "22000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental and Basic Computer",
            "Windows Operating System",
            "Microsoft Office",
            "Tally ERP 9",
            "Adobe Photoshop",
            "PageMaker & CorelDRAW",
            "C++",
            "Java",
            "Internet & HTML",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "ADFA",
        "course_name": "ADVANCE DIPLOMA IN FINANCIAL ACCOUNTING",
        "course_category": "Diploma Course",
        "duration": "18 Months",
        "fees": "20000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental and Basic Computer",
            "Windows Operating System",
            "Microsoft Office",
            "Tally ERP 9",
            "Adobe Photoshop",
            "PageMaker & CorelDRAW",
            "Advance Excel",
            "Feature & Configuration of Tally",
            "Internet & HTML",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "HTML",
        "course_name": "HYPER TEXT MARKUP LANGUAGE",
        "course_category": "Language Course",
        "duration": "01 Months",
        "fees": "5500",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "XML",
        "course_name": "EXTENSIBLE MARKUP LANGUAGE",
        "course_category": "Language Course",
        "duration": "01 Months",
        "fees": "8000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "C++",
        "course_name": "CERTIFICATE IN C++ PROGRAMMING",
        "course_category": "Language Course",
        "duration": "02 Months",
        "fees": "11000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCJP",
        "course_name": "CERTIFICATE IN CORE JAVA PROGRAMMING",
        "course_category": "Language Course",
        "duration": "03 Months",
        "fees": "14000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CPP",
        "course_name": "CERTIFICATE IN PYTHON PROGRAMMING",
        "course_category": "Language Course",
        "duration": "02 Months",
        "fees": "11500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Fundamental of Python",
            "Decision Making & Loop Statement",
            "File Handling in Python",
            "Database Connectivity in Python",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "C#",
        "course_name": "CERTIFICATE IN C# PROGRAMMING",
        "course_category": "Language Course",
        "duration": "02 Months",
        "fees": "11000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DHTML",
        "course_name": "DYNAMIC HYPER TEXT MARKUP LANGUAGE",
        "course_category": "Language Course",
        "duration": "01 Months",
        "fees": "7000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCT",
        "course_name": "CERTIFICATE IN COMPUTER TYPING",
        "course_category": "Typing Course",
        "duration": "03 Months",
        "fees": "3000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "English Typing",
            "Hindi Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BCTH",
        "course_name": "BASIC COMPUTER TYPING IN HINDI",
        "course_category": "Typing Course",
        "duration": "02 Months",
        "fees": "2000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Hindi Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "BCTE",
        "course_name": "BASIC COMPUTER TYPING IN ENGLISH",
        "course_category": "Typing Course",
        "duration": "02 Months",
        "fees": "2000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "English Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "DCT",
        "course_name": "DIPLOMA IN COMPUTER TYPING",
        "course_category": "Typing Course",
        "duration": "06 Months",
        "fees": "5500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "English Typing",
            "Hindi Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "ADCTS",
        "course_name": "ADVANCE DIPLOMA IN COMPUTER TYPING & SHORTHAND",
        "course_category": "Typing Course",
        "duration": "12 Months",
        "fees": "18000",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "English Typing",
            "Hindi Typing",
            "English Shorthand",
            "Hindi Shorthand",
            "Lab Project"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCHT",
        "course_name": "CERTIFICATE IN COMPUTER HINDI TYPING",
        "course_category": "Typing Course",
        "duration": "03 Months",
        "fees": "2500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "Hindi Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCET",
        "course_name": "CERTIFICATE IN COMPUTER ENGLISH TYPING",
        "course_category": "Typing Course",
        "duration": "03 Months",
        "fees": "2500",
        "instructor": "Reyaz Jalal",
        "subjects": [
            "English Typing"
        ],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCT",
        "course_name": "CERTIFICATE IN C+ TRAINING",
        "course_category": "Training Course",
        "duration": "01 Months",
        "fees": "8000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CCPT",
        "course_name": "CERTIFICATE IN C++ TRAINING",
        "course_category": "Training Course",
        "duration": "01 Months",
        "fees": "8000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CPT",
        "course_name": "CERTIFICATE IN PYTHON TRAINING",
        "course_category": "Training Course",
        "duration": "01 Months",
        "fees": "8000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "CSQLT",
        "course_name": "CERTIFICATE IN SQL TRAINING",
        "course_category": "Training Course",
        "duration": "01 Months",
        "fees": "8000",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    },
    {
        "course_code": "ES",
        "course_name": "English Spoken",
        "course_category": "English",
        "duration": "1 Year",
        "fees": "1200 / ₹ 300 (Per Months)",
        "instructor": "Reyaz Jalal",
        "subjects": [],
        "batches": [],
        "active": true
    }
].map(item => Object.freeze({
        ...item,
        subjects: Object.freeze([...(item.subjects || [])]),
        batches: Object.freeze([...(item.batches || [])])
    }))
);

export function normalizeCourseNameKey(name) {
    return courseStatusService.normalizeCourseName(name);
}

export function validateCourseInput(course) {
    const name = String(course?.course_name || '').trim();
    if (!name) return { valid: false, error: 'Course name is required.' };

    const duration = String(course?.duration || '').trim();
    if (!duration || !courseStatusService.parseCourseDuration(duration)) {
        return { valid: false, error: 'Enter a valid course duration (e.g. 6 Months, 1 Year).' };
    }

    const rawFee = course?.fees;
    if (rawFee !== null && rawFee !== undefined && String(rawFee).trim() !== '') {
        const feeStr = String(rawFee).trim();
        if (/^-\d/.test(feeStr)) {
            return { valid: false, error: 'Course fee cannot be negative.' };
        }
    }

    return { valid: true, error: null };
}

export function getValidatedCatalogCourses() {
    return WEBSITE_COURSE_CATALOG.filter(c => validateCourseInput(c).valid);
}

const LEGACY_RAW_CONTENT_MAP = new Map([
    ['microsoft word lab project', ['Microsoft Word', 'Lab Project']],
    ['microsoft excel lab project', ['Microsoft Excel', 'Lab Project']],
    ['microsoft powerpoint lab project', ['Microsoft PowerPoint', 'Lab Project']],
    ['adobe photoshop lab project', ['Adobe Photoshop', 'Lab Project']],
    ['adobe pagemaker lab project', ['Adobe PageMaker', 'Lab Project']],
    ['internet and email', ['Internet and Email']],
    ['inventory management account management features and configuration lab project', ['Inventory Management', 'Account Management', 'Features and Configuration', 'Lab Project']],
    ['inventory management account management feactures and configuration lab project', ['Inventory Management', 'Account Management', 'Features and Configuration', 'Lab Project']],
    ['coreldraw lab project', ['CorelDRAW', 'Lab Project']],
    ['microsoft word microsoft excel microsoft powerpoint microsoft outlook & microsoft access lab project', ['Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', 'Microsoft Outlook & Microsoft Access', 'Lab Project']],
    ['basic tally inventory management account management features and configuration lab project', ['Basic Tally', 'Inventory Management', 'Account Management', 'Features and Configuration', 'Lab Project']],
    ['fundamental windows operating system internet and email lab project', ['Fundamental', 'Windows Operating System', 'Internet and Email', 'Lab Project']],
    ['fundamental windows operating system microsoft excel tally erp 9 internet and email lab project', ['Fundamental', 'Windows Operating System', 'Microsoft Excel', 'Tally ERP 9', 'Internet and Email', 'Lab Project']],
    ['fundamental windows operating system microsoft word microsoft excel microsoft powerpoint tally erp 9 internet & email lab project', ['Fundamental', 'Windows Operating System', 'Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', 'Tally ERP 9', 'Internet & Email', 'Lab Project']],
    ['fundamental windows operating system microsoft word microsoft excel microsoft powerpoint microsoft outlook & access tally with gst internet & email lab project', ['Fundamental', 'Windows Operating System', 'Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', 'Microsoft Outlook & Access', 'Tally with GST', 'Internet & Email', 'Lab Project']],
    ['fundamental windows operating system microsoft word microsoft excel microsoft powerpoint internet and email lab project', ['Fundamental', 'Windows Operating System', 'Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', 'Internet and Email', 'Lab Project']],
    ['fundamental windows operating system adobe photoshop adobe pagemaker coreldraw internet and email lab project', ['Fundamental', 'Windows Operating System', 'Adobe Photoshop', 'Adobe PageMaker', 'CorelDRAW', 'Internet and Email', 'Lab Project']],
    ['microsoft word microsoft excel microsoft powerpoint lab project', ['Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', 'Lab Project']],
    ['fundamental and basic computer windows operating system microsoft office tally erp 9 adobe photoshop pagemaker & coreldraw internet & e-mail lab project', ['Fundamental and Basic Computer', 'Windows Operating System', 'Microsoft Office', 'Tally ERP 9', 'Adobe Photoshop', 'PageMaker & CorelDRAW', 'Internet & E-Mail', 'Lab Project']],
    ['fundamental and basic computer windows operating system microsoft office tally erp 9 adobe photoshop pagemaker & coreldraw c++ java internet & html lab project', ['Fundamental and Basic Computer', 'Windows Operating System', 'Microsoft Office', 'Tally ERP 9', 'Adobe Photoshop', 'PageMaker & CorelDRAW', 'C++', 'Java', 'Internet & HTML', 'Lab Project']],
    ['fundamental and basic computer windows operating system microsoft office tally erp 9 adobe photoshop pagemaker & coreldraw advance excel feature & configuration of tally internet & html lab project', ['Fundamental and Basic Computer', 'Windows Operating System', 'Microsoft Office', 'Tally ERP 9', 'Adobe Photoshop', 'PageMaker & CorelDRAW', 'Advance Excel', 'Feature & Configuration of Tally', 'Internet & HTML', 'Lab Project']],
    ['fundamental of python decision making & loop statement file handling in python data base connectivity in python lab project', ['Fundamental of Python', 'Decision Making & Loop Statement', 'File Handling in Python', 'Database Connectivity in Python', 'Lab Project']],
    ['english typing hindi typing', ['English Typing', 'Hindi Typing']],
    ['english typing hindi typing english shorthand hindi shorthand lab project', ['English Typing', 'Hindi Typing', 'English Shorthand', 'Hindi Shorthand', 'Lab Project']]
]);

/**
 * Safely parses stored course subjects from arrays, JSON strings, or delimited strings
 * without splitting multi-word subject names on spaces. Also repairs legacy unseparated
 * or old word-split catalog imports if they match known original catalog definitions.
 * @param {Array<string> | string | null | undefined} rawSubjects
 * @returns {string[]}
 */
export function parseCourseSubjects(rawSubjects) {
    let items = [];

    if (Array.isArray(rawSubjects)) {
        items = rawSubjects
            .map(s => (s === null || s === undefined ? '' : String(s).trim()))
            .filter(Boolean);
    } else if (typeof rawSubjects === 'string') {
        const trimmed = rawSubjects.trim();
        if (!trimmed) return [];

        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    items = parsed.map(s => String(s || '').trim()).filter(Boolean);
                }
            } catch {
                // Fall through to delimiter parsing
            }
        }

        if (items.length === 0) {
            if (/[,;\n|•]/.test(trimmed)) {
                items = trimmed.split(/[,;\n|•]+/).map(s => s.trim()).filter(Boolean);
            } else {
                items = [trimmed];
            }
        }
    }

    if (items.length === 0) return [];

    // If stored as a single unseparated legacy catalog string, normalize cleanly
    if (items.length === 1) {
        const key = items[0].replace(/\s+/g, ' ').toLowerCase();
        if (LEGACY_RAW_CONTENT_MAP.has(key)) {
            return [...LEGACY_RAW_CONTENT_MAP.get(key)];
        }
    }

    // If stored as a legacy space-split word array from old `content.split(' ')` import
    if (items.length > 2 && items.every(token => !token.includes(' '))) {
        const rejoinedKey = items.join(' ').replace(/\s+/g, ' ').toLowerCase();
        if (LEGACY_RAW_CONTENT_MAP.has(rejoinedKey)) {
            return [...LEGACY_RAW_CONTENT_MAP.get(rejoinedKey)];
        }
    }

    return items;
}

/**
 * Maps a subject name to a relevant Font Awesome icon class.
 * @param {string} subjectName
 * @returns {string}
 */
export function getSubjectIconClass(subjectName) {
    const s = String(subjectName || '').toLowerCase();
    if (s.includes('word')) return 'fas fa-file-word';
    if (s.includes('excel')) return 'fas fa-file-excel';
    if (s.includes('powerpoint')) return 'fas fa-file-powerpoint';
    if (s.includes('access') || s.includes('database') || s.includes('sql')) return 'fas fa-database';
    if (s.includes('internet') || s.includes('email') || s.includes('e-mail') || s.includes('outlook')) return 'fas fa-globe';
    if (s.includes('tally') || s.includes('account') || s.includes('inventory') || s.includes('gst') || s.includes('marg')) return 'fas fa-calculator';
    if (s.includes('photoshop') || s.includes('coreldraw') || s.includes('pagemaker')) return 'fas fa-palette';
    if (s.includes('typing') || s.includes('shorthand')) return 'fas fa-keyboard';
    if (s.includes('python') || s.includes('java') || s.includes('c++') || s.includes('c#') || s.includes('html') || s.includes('loop') || s.includes('file handling')) return 'fas fa-code';
    if (s.includes('lab project') || s.includes('project')) return 'fas fa-laptop-code';
    if (s.includes('windows') || s.includes('operating system') || s.includes('fundamental') || s.includes('basic computer') || s.includes('office')) return 'fas fa-desktop';
    return 'fas fa-book-open';
}
