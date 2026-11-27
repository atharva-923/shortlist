"""
Agent definitions for the AI Job Assistant.

Four specialized agents, each with a role, goal and backstory:
    1. Resume Analyzer
    2. Job Matching Specialist   (uses the Match Score Calculator tool)
    3. Resume Improvement Consultant
    4. Interview Preparation Coach

Their tasks live in tasks.py.
"""

from crewai import Agent, LLM
from crewai.tools import tool

# --------------------------------------------------------------------------
# Scoring method (used by the Job Matching Agent through a tool, so the math
# is done in Python and not by the LLM)
# --------------------------------------------------------------------------
WEIGHTS = {
    "required_skills": 0.50,
    "preferred_skills": 0.15,
    "experience": 0.15,
    "education": 0.10,
    "location_arrangement": 0.10,
}


@tool("Match Score Calculator")
def calculate_match_score(
    required_skills: float,
    preferred_skills: float,
    experience: float,
    education: float,
    location_arrangement: float,
) -> str:
    """Calculate the weighted job match score (0-100).
    Each argument is a component score from 0 to 100:
    required_skills (weight 50%), preferred_skills (15%), experience (15%),
    education (10%), location_arrangement (10%).
    Returns the final score and a fit label."""
    parts = {
        "required_skills": required_skills,
        "preferred_skills": preferred_skills,
        "experience": experience,
        "education": education,
        "location_arrangement": location_arrangement,
    }
    total = 0.0
    for name, value in parts.items():
        try:
            v = max(0.0, min(100.0, float(value)))
        except (TypeError, ValueError):
            v = 0.0
        total += v * WEIGHTS[name]
    total = round(total, 1)
    if total >= 80:
        label = "Strong match"
    elif total >= 60:
        label = "Good match"
    elif total >= 40:
        label = "Partial match"
    else:
        label = "Weak match"
    return f"Final score: {total}/100 ({label})"


# --------------------------------------------------------------------------
# Agents
# --------------------------------------------------------------------------
def build_agents(llm: LLM) -> tuple:
    """Create the four agents.
    Returns (resume_analyzer, job_matcher, resume_improver, interview_coach)."""

    resume_analyzer = Agent(
        role="Resume Analyzer",
        goal="Extract skills, education and experience from the resume and "
             "flag any missing information.",
        backstory="You are a senior technical recruiter who has screened "
                  "thousands of resumes. You only report what is actually "
                  "written in the resume and never invent details.",
        llm=llm,
        allow_delegation=False,
        verbose=False,
    )

    job_matcher = Agent(
        role="Job Matching Specialist",
        goal="Compare the candidate with job requirements, score each job "
             "with the defined scoring method and rank the opportunities.",
        backstory="You are a career coach and talent-matching analyst. You are "
                  "honest about gaps and always use the Match Score Calculator "
                  "tool for the final score instead of calculating it yourself.",
        tools=[calculate_match_score],
        llm=llm,
        allow_delegation=False,
        verbose=False,
    )

    resume_improver = Agent(
        role="Resume Improvement Consultant",
        goal="Suggest honest, practical resume improvements, relevant "
             "keywords and better ways to present projects and experience.",
        backstory="You are a professional resume writer focused on ATS-friendly "
                  "resumes. You never suggest fabricating skills, experience or "
                  "metrics; you only help present real work more clearly.",
        llm=llm,
        allow_delegation=False,
        verbose=False,
    )

    interview_coach = Agent(
        role="Interview Preparation Coach",
        goal="Prepare the candidate with role-specific technical and HR "
             "questions and a focused preparation plan.",
        backstory="You are an experienced hiring manager and interview coach "
                  "who knows what interviewers really ask for each role and "
                  "experience level.",
        llm=llm,
        allow_delegation=False,
        verbose=False,
    )

    return resume_analyzer, job_matcher, resume_improver, interview_coach   